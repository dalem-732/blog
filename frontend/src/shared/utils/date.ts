// src/shared/utils/date.ts

/**
 * Форматирует объект Date в строку YYYY-MM-DD (локальное время, без UTC смещения).
 */
export const formatLocalDate = (date: Date): string => {
	const year = date.getFullYear()
	const month = String(date.getMonth() + 1).padStart(2, "0")
	const day = String(date.getDate()).padStart(2, "0")
	return `${year}-${month}-${day}`
}

/**
 * Парсит строку YYYY-MM-DD в объект Date (локальное время, без UTC смещения).
 * Возвращает null для пустой строки или невалидного формата.
 * Проверяет, что компоненты даты соответствуют введённым значениям.
 */
export const parseLocalDate = (dateStr: string): Date | null => {
	if (!dateStr) return null
	const parts = dateStr.split("-")
	if (parts.length !== 3) return null
	const year = parseInt(parts[0], 10)
	const month = parseInt(parts[1], 10) - 1
	const day = parseInt(parts[2], 10)
	if (isNaN(year) || isNaN(month) || isNaN(day)) return null
	const date = new Date(year, month, day)
	// Проверяем, что компоненты совпадают (чтобы отловить некорректные даты, например 32 апреля)
	if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) {
		return null
	}
	return date
}