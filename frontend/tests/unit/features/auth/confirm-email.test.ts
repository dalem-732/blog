import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest"
import { configureStore } from "@reduxjs/toolkit"
import axios from "axios"

const storage = new Map<string, string>()
vi.stubGlobal("localStorage", {
	getItem: (key: string) => storage.get(key) ?? null,
	setItem: (key: string, value: string) => {
		storage.set(key, value)
	},
	removeItem: (key: string) => {
		storage.delete(key)
	},
	clear: () => {
		storage.clear()
	},
	get length() {
		return storage.size
	},
	key: (index: number) => Array.from(storage.keys())[index] ?? null,
})

vi.mock("axios", async () => {
	const actual = await vi.importActual<typeof import("axios")>("axios")
	return {
		...actual,
		default: {
			...actual.default,
			get: vi.fn(),
			isAxiosError: actual.default.isAxiosError,
		},
	}
})

describe("ConfirmEmail thunk", () => {
	let ConfirmEmail: typeof import("@/features/auth/model/actions").ConfirmEmail
	let authReducer: typeof import("@/features/auth/model/slice").authReducer

	beforeAll(async () => {
		const actions = await import("@/features/auth/model/actions")
		const slice = await import("@/features/auth/model/slice")
		ConfirmEmail = actions.ConfirmEmail
		authReducer = slice.authReducer
	})

	const mockGet = vi.mocked(axios.get)

	beforeEach(() => {
		storage.clear()
		mockGet.mockReset()
	})

	it("успешно подтверждает email", async () => {
		mockGet.mockResolvedValue({ data: { message: "Почта успешно подтверждена!" } })
		const store = configureStore({ reducer: { auth: authReducer } })
		const result = await store.dispatch(ConfirmEmail("valid-token"))

		expect(ConfirmEmail.fulfilled.match(result)).toBe(true)
		expect(mockGet).toHaveBeenCalledWith(
			expect.stringContaining("/auth/verify-email"),
			expect.objectContaining({
				params: { token: "valid-token" },
				withCredentials: true,
				skipGlobalServerError: true,
			}),
		)
	})

	it("маппит «Почта уже подтверждена» в EN", async () => {
		mockGet.mockRejectedValue({
			isAxiosError: true,
			response: {
				data: { detail: "Почта уже подтверждена" },
				status: 400,
			},
		})
		const store = configureStore({ reducer: { auth: authReducer } })
		const result = await store.dispatch(ConfirmEmail("used-token"))

		expect(ConfirmEmail.rejected.match(result)).toBe(true)
		expect(result.payload).toBe("This email is already confirmed. You can sign in.")
	})

	it("маппит русский невалидный токен бэка в EN", async () => {
		mockGet.mockRejectedValue({
			isAxiosError: true,
			response: {
				data: { detail: "Неверный или истекший токен" },
				status: 400,
			},
		})
		const store = configureStore({ reducer: { auth: authReducer } })
		const result = await store.dispatch(ConfirmEmail("bad-token"))

		expect(result.payload).toBe("This confirmation link is invalid or has expired.")
	})

	it("маппит «Токен истёк» в invalid/expired", async () => {
		mockGet.mockRejectedValue({
			isAxiosError: true,
			response: {
				data: { detail: "Токен истёк" },
				status: 400,
			},
		})
		const store = configureStore({ reducer: { auth: authReducer } })
		const result = await store.dispatch(ConfirmEmail("expired-token"))

		expect(result.payload).toBe("This confirmation link is invalid or has expired.")
	})

	it("маппит пустой detail от API в invalid/expired", async () => {
		mockGet.mockRejectedValue({
			isAxiosError: true,
			response: {
				data: {},
				status: 400,
			},
		})
		const store = configureStore({ reducer: { auth: authReducer } })
		const result = await store.dispatch(ConfirmEmail("bad-token"))

		expect(result.payload).toBe("This confirmation link is invalid or has expired.")
	})
})
