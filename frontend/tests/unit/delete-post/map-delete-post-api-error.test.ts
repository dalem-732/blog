import { AxiosError, type InternalAxiosRequestConfig } from "axios"
import { describe, expect, it } from "vitest"
import {
	DELETE_POST_ERROR_FALLBACK,
	mapDeletePostApiError,
} from "@/features/delete-post/lib/map-delete-post-api-error"

const mockConfig = { url: "/posts/post-1", headers: {} } as InternalAxiosRequestConfig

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

describe("mapDeletePostApiError", () => {
	it("maps 403 from backend to English permission message", () => {
		const error = createAxiosError(403, "Not enough permissions")

		expect(mapDeletePostApiError(error)).toBe("You are not allowed to delete this post.")
	})

	it("maps Russian permission error to English", () => {
		const error = createAxiosError(403, "Недостаточно прав для удаления поста")

		expect(mapDeletePostApiError(error)).toBe("You are not allowed to delete this post.")
	})

	it("maps 404 from backend to English not found message", () => {
		const error = createAxiosError(404, "Post not found")

		expect(mapDeletePostApiError(error)).toBe("Post not found.")
	})

	it("maps Russian not found error to English", () => {
		const error = createAxiosError(404, "Пост не найден")

		expect(mapDeletePostApiError(error)).toBe("Post not found.")
	})

	it("maps unknown Russian detail to fallback", () => {
		const error = createAxiosError(500, "Внутренняя ошибка сервера")

		expect(mapDeletePostApiError(error)).toBe(DELETE_POST_ERROR_FALLBACK)
	})

	it("passes through English backend detail", () => {
		const error = createAxiosError(409, "Post is locked for moderation.")

		expect(mapDeletePostApiError(error)).toBe("Post is locked for moderation.")
	})

	it("returns fallback for non-axios errors", () => {
		expect(mapDeletePostApiError(new Error("network"))).toBe(DELETE_POST_ERROR_FALLBACK)
	})
})
