import { describe, it, expect } from "vitest"
import { getErrorMessage } from "@/features/auth/model/actions"
import { AxiosError, type InternalAxiosRequestConfig } from "axios"

describe("OAuth error mapping", () => {
	const createAxiosError = (status: number, detail: string) => {
		const config: InternalAxiosRequestConfig = {
			headers: {},
		} as InternalAxiosRequestConfig
		return new AxiosError(
			"Request failed",
			"ERR_BAD_RESPONSE",
			config,
			undefined,
			{
				status,
				statusText: "Error",
				data: { detail },
				headers: {},
				config,
			}
		)
	}

	it("maps Russian 'email_required' to English fallback", () => {
		const error = createAxiosError(400, "email_required")
		const message = getErrorMessage(error, "Failed to complete social login.")
		expect(message).toBe("Failed to complete social login.")
	})

	it("maps other Russian details to fallback", () => {
		const error = createAxiosError(400, "Что-то пошло не так")
		const message = getErrorMessage(error, "Something went wrong.")
		expect(message).toBe("Something went wrong.")
	})

	it("maps English details as-is", () => {
		const error = createAxiosError(400, "Invalid code")
		const message = getErrorMessage(error, "Fallback")
		expect(message).toBe("Invalid code")
	})

	it("returns fallback for empty detail", () => {
		const config: InternalAxiosRequestConfig = {
			headers: {},
		} as InternalAxiosRequestConfig
		const error = new AxiosError(
			"Request failed",
			"ERR_BAD_RESPONSE",
			config,
			undefined,
			{
				status: 400,
				statusText: "Error",
				data: {},
				headers: {},
				config,
			}
		)
		const message = getErrorMessage(error, "Fallback")
		expect(message).toBe("Fallback")
	})

	it("handles axios error without response", () => {
		const error = new Error("Network error")
		const message = getErrorMessage(error, "Fallback")
		expect(message).toBe("Fallback")
	})
})