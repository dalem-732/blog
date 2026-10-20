import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { formatPostDate } from "@/entities/post/model/helpers"

describe("formatPostDate", () => {
	beforeEach(() => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date("2026-06-18T12:00:00.000Z"))
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it("returns empty string for empty published_at", () => {
		expect(formatPostDate("")).toBe("")
	})

	it("formats recent date without year", () => {
		expect(formatPostDate("2026-04-22T16:34:06.388242Z")).toBe("April 22")
	})

	it("formats date older than a year with year", () => {
		expect(formatPostDate("2024-01-15T10:00:00.000Z")).toBe("January 15, 2024")
	})

	it("includes year when post age is at least 365 days", () => {
		expect(formatPostDate("2025-06-18T12:00:00.000Z")).toBe("June 18, 2025")
	})
})
