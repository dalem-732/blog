import { describe, expect, it } from "vitest"
import { AxiosError, type InternalAxiosRequestConfig } from "axios"
import {
	mapSaveDraftApiError,
	SAVE_DRAFT_ERROR_FALLBACK,
} from "@/features/save-draft"

const mockConfig = { url: "/posts/draft", headers: {} } as InternalAxiosRequestConfig

const createAxiosError = (status: number, detail: string) =>
	new AxiosError(
		"Request failed",
		AxiosError.ERR_BAD_RESPONSE,
		mockConfig,
		{},
		{
			status,
			statusText: "Error",
			data: { detail },
			headers: {},
			config: mockConfig,
		},
	)

describe("mapSaveDraftApiError", () => {
	it("maps 403 to 'You are not allowed to edit this post.'", () => {
		const error = createAxiosError(403, "Not enough permissions")
		expect(mapSaveDraftApiError(error)).toBe("You are not allowed to edit this post.")
	})

	it("maps Russian 403 to same", () => {
		const error = createAxiosError(403, "Нет прав на редактирование")
		expect(mapSaveDraftApiError(error)).toBe("You are not allowed to edit this post.")
	})

	it("maps 404 to 'Post not found.'", () => {
		const error = createAxiosError(404, "Post not found")
		expect(mapSaveDraftApiError(error)).toBe("Post not found.")
	})

	it("maps Russian 404 to same", () => {
		const error = createAxiosError(404, "Пост не найден")
		expect(mapSaveDraftApiError(error)).toBe("Post not found.")
	})

	it("maps 'string_too_short' or 'at least 50' to content length error", () => {
		const error1 = createAxiosError(422, "Content must be at least 50 characters")
		expect(mapSaveDraftApiError(error1)).toBe("Content must be at least 50 characters.")

		const error2 = createAxiosError(422, "string_too_short")
		expect(mapSaveDraftApiError(error2)).toBe("Content must be at least 50 characters.")
	})

	it("returns fallback for unknown Russian detail", () => {
		const error = createAxiosError(500, "Внутренняя ошибка сервера")
		expect(mapSaveDraftApiError(error)).toBe(SAVE_DRAFT_ERROR_FALLBACK)
	})

	it("returns English detail as-is", () => {
		const error = createAxiosError(400, "Draft title is required")
		expect(mapSaveDraftApiError(error)).toBe("Draft title is required")
	})

	it("returns fallback when detail is missing", () => {
		expect(mapSaveDraftApiError(new Error("network"))).toBe(SAVE_DRAFT_ERROR_FALLBACK)
	})
})