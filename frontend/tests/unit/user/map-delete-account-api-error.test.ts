import { AxiosError, type InternalAxiosRequestConfig } from "axios"
import { describe, expect, it } from "vitest"
import {
	DELETE_ACCOUNT_ERROR_FALLBACK,
	mapDeleteAccountApiError,
} from "@/entities/user/model/map-delete-account-api-error"

const mockConfig = { url: "/users/me/deletion", headers: {} } as InternalAxiosRequestConfig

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

describe("mapDeleteAccountApiError", () => {
	it("maps wrong current password from backend to English", () => {
		const error = createAxiosError(400, "Неверный текущий пароль")

		expect(mapDeleteAccountApiError(error)).toBe("Current password is incorrect.")
	})

	it("returns fallback for unknown Cyrillic detail", () => {
		const error = createAxiosError(500, "Внутренняя ошибка сервера")

		expect(mapDeleteAccountApiError(error)).toBe(DELETE_ACCOUNT_ERROR_FALLBACK)
	})

	it("returns English detail as-is", () => {
		const error = createAxiosError(500, "Account deletion is temporarily unavailable")

		expect(mapDeleteAccountApiError(error)).toBe("Account deletion is temporarily unavailable")
	})

	it("returns fallback when detail is missing", () => {
		expect(mapDeleteAccountApiError(new Error("network"))).toBe(DELETE_ACCOUNT_ERROR_FALLBACK)
	})
})
