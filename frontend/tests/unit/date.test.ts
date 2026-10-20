// tests/unit/date.test.ts

import { describe, it, expect } from "vitest"
import { formatLocalDate, parseLocalDate } from "@/shared/utils/date"

describe("date utils", () => {
	describe("formatLocalDate", () => {
		it("форматирует дату в YYYY-MM-DD без смещения", () => {
			const date = new Date(2026, 3, 19)
			expect(formatLocalDate(date)).toBe("2026-04-19")
		})

		it("добавляет ведущие нули для месяца и дня", () => {
			const date = new Date(2026, 0, 5)
			expect(formatLocalDate(date)).toBe("2026-01-05")
		})
	})

	describe("parseLocalDate", () => {
		it("парсит строку YYYY-MM-DD в объект Date", () => {
			const date = parseLocalDate("2026-04-19")
			expect(date).toBeInstanceOf(Date)
			expect(date?.getFullYear()).toBe(2026)
			expect(date?.getMonth()).toBe(3)
			expect(date?.getDate()).toBe(19)
		})

		it("возвращает null для пустой строки", () => {
			expect(parseLocalDate("")).toBeNull()
		})

		it("возвращает null для невалидной строки", () => {
			expect(parseLocalDate("2026-04-32")).toBeNull()
			expect(parseLocalDate("invalid")).toBeNull()
		})
	})
})