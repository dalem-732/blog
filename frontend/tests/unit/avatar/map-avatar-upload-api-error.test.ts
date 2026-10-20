import { AxiosError, type InternalAxiosRequestConfig } from "axios"
import { describe, expect, it } from "vitest"
import {
	AVATAR_UPLOAD_ERROR_FALLBACK,
	FORMAT_ERROR_MESSAGE,
	mapAvatarUploadApiError,
	SIZE_ERROR_MESSAGE,
} from "@/features/avatar-upload"

const mockConfig = { url: "/users/me/avatar", headers: {} } as InternalAxiosRequestConfig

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

describe("mapAvatarUploadApiError", () => {
	it("maps Russian format error from backend to English", () => {
		const error = createAxiosError(
			400,
			"Неверный формат. Поддерживаются только JPG, PNG и WEBP.",
		)

		expect(mapAvatarUploadApiError(error)).toBe(FORMAT_ERROR_MESSAGE)
	})

	it("maps Russian size error from backend to English", () => {
		const error = createAxiosError(400, "Файл слишком большой. Максимальный размер — 300 КБ.")

		expect(mapAvatarUploadApiError(error)).toBe(SIZE_ERROR_MESSAGE)
	})

	it("maps Russian upload failure to English fallback", () => {
		const error = createAxiosError(500, "Не удалось загрузить аватар: storage unavailable")

		expect(mapAvatarUploadApiError(error)).toBe(AVATAR_UPLOAD_ERROR_FALLBACK)
	})

	it("maps Russian save failure to English fallback", () => {
		const error = createAxiosError(
			500,
			"Не удалось сохранить аватар. Проверьте MinIO и формат файла.",
		)

		expect(mapAvatarUploadApiError(error)).toBe(AVATAR_UPLOAD_ERROR_FALLBACK)
	})

	it("passes through English backend detail", () => {
		const error = createAxiosError(400, "Avatar storage quota exceeded.")

		expect(mapAvatarUploadApiError(error)).toBe("Avatar storage quota exceeded.")
	})

	it("returns fallback for unknown errors", () => {
		expect(mapAvatarUploadApiError(new Error("network"))).toBe(AVATAR_UPLOAD_ERROR_FALLBACK)
	})
})
