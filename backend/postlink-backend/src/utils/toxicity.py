# src/utils/toxicity.py
"""
AI-модерация токсичности сообщений чата (ТЗ п. 8.7.1).

Модель: unitary/multilingual-toxic-xlm-roberta.

Выбрана вместо unitary/toxic-bert намеренно: чат в PostLink русскоязычный,
а toxic-bert обучен и валидировался только на английском (см. официальный
model card unitary/toxic-bert на HuggingFace). multilingual-toxic-xlm-roberta
обучена и протестирована на 7 языках: english, french, spanish, italian,
portuguese, turkish, russian — то есть реально применима к нашему трафику.

Архитектурное отличие от toxic-bert, важное для парсинга вывода:
у multilingual-модели ОДНА выходная метка — "toxic" (см. её config.json:
id2label = {"0": "toxic"}), а не шесть категорий (toxic/severe_toxic/
obscene/threat/insult/identity_hate), как у оригинального toxic-bert.
Это НЕ multi-label классификатор по шести осям — это единый скор общей
токсичности. Код ниже рассчитан именно на этот контракт; при смене модели
на другую из семейства unitary (например обратно на toxic-bert) нужно
свериться с её config.json и поправить TOXIC_LABELS.

Известное ограничение (задокументировано самими авторами на всех model
card'ах unitary/*): HuggingFace-инференс через transformers.pipeline даёт
немного иные числа, чем оригинальная библиотека github.com/unitaryai/detoxify
для тех же входов. Разница не критична для порогового решения toxic/not-toxic
при threshold=0.5, но стоит иметь в виду при подборе threshold под конкретный
трафик проекта.
"""

import asyncio
import logging
import os
from typing import Optional

logger = logging.getLogger(__name__)

# ─────────────────────────────────────────────
# Параметры модерации
# ─────────────────────────────────────────────
TOXICITY_MODEL_NAME = "unitary/multilingual-toxic-xlm-roberta"
TOXICITY_THRESHOLD = 0.5
MAX_MESSAGE_LENGTH = 1000

# Локально/в тестах не тянем HF-модель (минуты на первую загрузку + fail).
_SKIP_TOXICITY = os.getenv("ENVIRONMENT", "development") in {"development", "test"} \
    or os.getenv("POSTLINK_TESTING") == "1" \
    or os.getenv("TOXICITY_DISABLED", "").lower() in {"1", "true", "yes"}

# [ВАЖНО] У этой модели единственная метка — "toxic" (см. докстринг выше
# и её config.json: id2label = {"0": "toxic"}). Не путать с TOXIC_LABELS
# из toxic-bert (6 категорий) — при смене модели набор меток другой.
TOXIC_LABELS = {"toxic"}

# Ленивое хранилище модели и синхронизация загрузки
_toxicity_model = None
_toxicity_load_attempted = False
_model_lock = asyncio.Lock()


def _load_pipeline_sync(model_name: str = TOXICITY_MODEL_NAME):
    """
    Синхронная загрузка pipeline (выполняется в threadpool).
    Импорт transformers/torch внутри функции — не тянуть их при
    импорте модуля, если toxicity вообще не используется в сессии.
    """
    from transformers import pipeline  # импорт внутри функции

    try:
        import torch
        device = 0 if torch.cuda.is_available() else -1
    except Exception:
        device = -1

    # [FIX] top_k=None вместо deprecated return_all_scores=True.
    # С transformers >= 4.30 return_all_scores даёт DeprecationWarning
    # и внутренне маппится на top_k — использовать его дальше нельзя,
    # поведение для версий 5.x не документировано и не гарантировано.
    #
    # function_to_apply="sigmoid": модель обучена как single-label
    # с сигмоидой на выходе (bias-oriented toxic/not-toxic score,
    # не softmax-нормализация между несколькими категориями).
    return pipeline(
        "text-classification",
        model=model_name,
        device=device,
        top_k=None,
        function_to_apply="sigmoid",
    )


async def get_toxicity_model() -> Optional[object]:
    """
    Лениво загружает и кэширует модель. Возвращает объект pipeline или
    None при ошибке загрузки (например модель недоступна/сеть недоступна).
    Неудачная загрузка тоже кэшируется — без повторных минутных попыток
    на каждое сообщение.
    """
    global _toxicity_model, _toxicity_load_attempted
    if _toxicity_load_attempted:
        return _toxicity_model

    async with _model_lock:
        if _toxicity_load_attempted:
            return _toxicity_model
        try:
            _toxicity_model = await asyncio.to_thread(_load_pipeline_sync)
            logger.info("Toxicity model loaded: %s", TOXICITY_MODEL_NAME)
        except Exception:
            logger.exception("Failed to load toxicity model")
            _toxicity_model = None
        finally:
            _toxicity_load_attempted = True
    return _toxicity_model


def _normalize_predictions(preds) -> list[dict]:
    """
    Приводит вывод pipeline к единому плоскому списку [{label, score}, ...]
    независимо от формы, которую вернула конкретная версия transformers.

    С top_k=None и одним текстом на входе актуальные версии (>=4.30)
    возвращают List[List[Dict]] — внешний список per-текст, внутренний —
    per-категория (здесь категория одна — "toxic"). Но т.к. поведение
    исторически нестабильно между версиями (issue
    huggingface/transformers#23092, #25251), функция не полагается на
    одну фиксированную форму, а разворачивает произвольную глубину
    вложенности до первого dict с ключами "label"/"score".

    Бросает ValueError, если после разворачивания не нашли валидных
    dict-элементов — вызывающий код должен считать это ошибкой
    inference, не тихо возвращать пустой список.
    """
    def _flatten(obj):
        if isinstance(obj, dict):
            if "label" in obj and "score" in obj:
                yield obj
            return
        if isinstance(obj, (list, tuple)):
            for item in obj:
                yield from _flatten(item)
            return
        # Строка, число, None и т.п. — не валидный элемент предсказания.
        # Явно не даём здесь тихо провалиться в for-цикл по символам строки
        # (это и была причина 'str' object has no attribute 'get').
        return

    flat = list(_flatten(preds))
    if not flat:
        raise ValueError(
            f"Could not extract predictions from pipeline output: "
            f"type={type(preds).__name__}, repr={preds!r:.200}"
        )
    return flat


async def is_message_toxic(text: str, threshold: float = TOXICITY_THRESHOLD) -> bool:
    """
    Возвращает True, если сообщение считается токсичным — score метки
    "toxic" >= threshold.

    Все тяжёлые операции (загрузка модели, inference) выполняются в
    threadpool.

    Политика при сбоях:
    - модель не загрузилась / недоступна → fail-open (пропускаем), иначе
      локальный/стендовый чат мёртв без HF-весов; согласовано с routes.py
      («при недоступной модели пропускаем»).
    - ошибка inference при живой модели → fail-closed (блокируем).
    """
    if not text or not text.strip():
        return False

    if _SKIP_TOXICITY:
        return False

    if len(text) > MAX_MESSAGE_LENGTH:
        logger.info("Message too long for toxicity check (blocked). Len=%d", len(text))
        return True

    model = await get_toxicity_model()
    if model is None:
        logger.warning("Toxicity model unavailable; allowing message (fail-open)")
        return False

    try:
        preds = await asyncio.to_thread(model, text)
        scores = _normalize_predictions(preds)

        for item in scores:
            label = str(item.get("label", "")).lower()
            score = float(item.get("score", 0.0))
            if label in TOXIC_LABELS and score >= threshold:
                logger.info(
                    "Message flagged as toxic: label=%s score=%.3f", label, score
                )
                return True
        return False

    except Exception:
        logger.exception("Toxicity check failed during model inference")
        return True
