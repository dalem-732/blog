// Мок-режим чата включается только через VITE_USE_CHAT_MOCK (e2e-сборка
// задаёт его явно в scripts/preview-with-mock.cjs). Прежний рантайм-флаг
// localStorage.E2E_MOCK_CHAT больше не читается — приложение не должно
// зависеть от тестовых хуков в прод-коде.
export const EMOJI_PICKER = ["👍", "❤️", "😂", "😮", "😢", "😡"]
