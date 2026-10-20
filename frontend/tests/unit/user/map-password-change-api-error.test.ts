import { AxiosError, type InternalAxiosRequestConfig } from "axios"
import { describe, expect, it } from "vitest"
import {
	mapPasswordChangeApiError,
	PASSWORD_CHANGE_ERROR_FALLBACK,
} from "@/entities/user/model/map-password-change-api-error"
import { PASSWORD_SPECIAL_CHARS_HINT } from "@/features/auth/model/validation"

const mockConfig = { url: "/users/me/password", headers: {} } as InternalAxiosRequestConfig

const createAxiosError = (status: number, detail: unknown) =>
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

describe("mapPasswordChangeApiError", () => {
	it("maps wrong current password from backend to English", () => {
		const error = createAxiosError(400, "Неверный текущий пароль")

		expect(mapPasswordChangeApiError(error)).toBe("Current password is incorrect.")
	})

	it("maps password confirmation mismatch from backend to English", () => {
		const error = createAxiosError(400, "Новый пароль и подтверждение не совпадают")

		expect(mapPasswordChangeApiError(error)).toBe("Passwords do not match.")
	})

	it("maps same-as-old password error from backend to English", () => {
		const error = createAxiosError(400, "Новый пароль должен отличаться от текущего")

		expect(mapPasswordChangeApiError(error)).toBe(
			"New password must be different from your current password.",
		)
	})

	it("maps unknown Russian detail to English fallback", () => {
		const error = createAxiosError(500, "Внутренняя ошибка сервера")

		expect(mapPasswordChangeApiError(error)).toBe(PASSWORD_CHANGE_ERROR_FALLBACK)
	})

	it("maps FastAPI validation array detail to English", () => {
		const error = createAxiosError(422, [{
			type: "value_error",
			loc: ["body", "new_password"],
			msg: "Password must contain at least one special character",
		}])

		expect(mapPasswordChangeApiError(error)).toBe(PASSWORD_SPECIAL_CHARS_HINT)
	})

	it("passes through English backend detail", () => {
		const error = createAxiosError(400, "Password must contain at least 12 characters")

		expect(mapPasswordChangeApiError(error)).toBe("Password must contain at least 12 characters")
	})

	it("returns fallback for non-axios errors", () => {
		expect(mapPasswordChangeApiError(new Error("network"))).toBe(PASSWORD_CHANGE_ERROR_FALLBACK)
	})
})
