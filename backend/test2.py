import pandas as pd

def distribute_tires_optimized(tire_lengths, tire_counts, strip_capacity):
    """
    Распределяет шины по полосам с учетом их длины и количества.

    :param tire_lengths: Список длин шин.
    :param tire_counts: Список количеств шин соответствующих длинам.
    :param strip_capacity: Максимальная длина полосы.
    :return: Список полос с шинами и их общей длиной.
    """
    strips = []
    tire_items = []

    # Создаем список всех шин с учетом их количества
    for length, count in zip(tire_lengths, tire_counts):
        tire_items.extend([length] * count)

    # Сортируем шины по убыванию длины
    tire_items.sort(reverse=True)

    while tire_items:
        current_strip = []
        current_sum = 0

        # Итеративно добавляем шины в текущую полосу
        for length in tire_items[:]:  # Проходим по копии списка
            if current_sum + length + (5 if current_strip else 0) <= strip_capacity:
                if current_strip:  # Если полоса не пустая, добавляем 5
                    current_strip.append(5)  # Добавляем 5 для разделения
                current_strip.append(length)
                current_sum += length + (5 if current_strip else 0)  # Обновляем сумму
                tire_items.remove(length)  # Удаляем добавленную шину из списка

        strips.append((current_strip, current_sum))

    return strips


def process_section(df_cleaned, section, remainder_dict):
    # Фильтруем DataFrame по текущему сечению
    filtered_df = df_cleaned[df_cleaned.iloc[:, 5] == section]

    # Удаляем строки с NaN в нужных столбцах
    filtered_df_cleaned = filtered_df.dropna(subset=[filtered_df.columns[3], filtered_df.columns[4]])

    # Заменяем запятую на точку и преобразуем в float
    tire_lengths_m = filtered_df_cleaned.iloc[:, 4].str.replace(',', '.').astype(float).tolist()

    # Преобразуем количество шин в int
    tire_counts = filtered_df_cleaned.iloc[:, 3].astype(int).tolist()

    # Переводим в метры
    tire_lengths = [round(x * 1000.0, 6) for x in tire_lengths_m]

    strip_capacity = 4000.0  # Длина мерной полосы в мм

    if len(tire_lengths) != len(tire_counts):
        print(f"Ошибка: количество длин шин не совпадает с количеством шин для сечения {section}.")
        return

    result = distribute_tires_optimized(tire_lengths, tire_counts, strip_capacity)

    total_length_strips = len(result) * strip_capacity
    total_remainder = 0.0
    total_cuts = 0
    cut_length = 5.0

    for i, (strip, total_length) in enumerate(result):
        remainder = strip_capacity - total_length
        total_remainder += remainder
        cuts_in_strip = (len(strip) - 1) // 2
        total_cuts += cuts_in_strip
        if remainder > 5:
            strip.append(5)
            total_cuts += 1
        if remainder > 100:
            print("\n" + "=" * 30)
            print(f"🚀📍" * 10 + f" Внимание! Остаток слишком большой! = {remainder} " + "📍🚀" * 10)
            print("=" * 30 + "\n")

        # Формируем строку вывода для полосы
        unique_elements = {}
        for length in strip:
            if length in unique_elements:
                unique_elements[length] += 1
            else:
                unique_elements[length] = 1

        # Отделяем элемент 5 для вывода в конце
        five_count = unique_elements.pop(5, None)

        # Формируем вывод для остальных элементов
        strip_output = ', '.join([f"{length}: отрезать {count} раз" for length, count in unique_elements.items()])

        # Добавляем элемент 5 в конец, если он существует
        if five_count is not None:
            strip_output += f", 5: количество резов = {five_count}"

        print(f"Полоса {i + 1} для сечения {section}: [{strip_output}] (Остаток: {remainder:.2f} мм)")

        # Добавляем остаток в словарь для текущего сечения
        if remainder > 99:
            remainder_dict.setdefault(section, []).append(remainder)

    total_cut_length = total_cuts * cut_length
    percentage_remainder = (total_remainder / total_length_strips) * 100 if total_length_strips > 0 else 0
    percentage_cuts = (total_cut_length / total_length_strips) * 100 if total_length_strips > 0 else 0

    print(f"\nСуммарная длина всех полос для сечения {section}: {total_length_strips:.2f} мм это {int(total_length_strips/4000)} полос(ы)")
    print(f"Суммарный остаток для сечения {section}: {total_remainder:.2f} мм")
    print(f"Процент остатка от всей длины полос для сечения {section}: {percentage_remainder:.2f}%")
    print(f"Количество резов для сечения {section}: {total_cuts} (Общая длина резов: {total_cut_length:.2f} мм)")
    print(f"Процент резов от всей длины полос для сечения {section}: {percentage_cuts:.2f}%\n")


def main():
    # Читаем данные из Excel файла
    file_path = input("Введите путь к Excel файлу: ")

    try:
        df = pd.read_excel(file_path, skiprows=2)
    except Exception as e:
        print(f"Ошибка при чтении файла: {e}")
        return

    # Удаляем строки с NaN в нужных столбцах
    df_cleaned = df.dropna(subset=[df.columns[3], df.columns[4], df.columns[5]])

    # Получаем уникальные виды сечений
    section_types = df_cleaned.iloc[:, 5].unique().tolist()
    print("Уникальные виды сечений:", section_types)

    # Создаем словарь для остатков
    remainder_dict = {}

    # Проходим по каждому уникальному сечению и выполняем расчеты
    for section in section_types:
        process_section(df_cleaned, section, remainder_dict)

    # Выводим словарь остатков в конце
    print("Словарь остатков по сечениям:")
    for section, remainders in remainder_dict.items():
        print(f"{section}: {remainders} мм")


if __name__ == "__main__":
    main()
