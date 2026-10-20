import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest"
import { configureStore } from "@reduxjs/toolkit"
import axios from "axios"

const storage = new Map<string, string>()
vi.stubGlobal("localStorage", {
	getItem: (key: string) => storage.get(key) ?? null,
	setItem: (key: string, value: string) => { storage.set(key, value) },
	removeItem: (key: string) => { storage.delete(key) },
	clear: () => { storage.clear() },
	get length() { return storage.size },
	key: (index: number) => Array.from(storage.keys())[index] ?? null,
})

vi.mock("axios", async () => {
	const actual = await vi.importActual<typeof import("axios")>("axios")
	return {
		...actual,
		default: {
			...actual.default,
			post: vi.fn(),
			isAxiosError: actual.default.isAxiosError,
		},
	}
})

type AuthActionsModule = typeof import("@/features/auth/model/actions")
type AuthSliceModule = typeof import("@/features/auth/model/slice")

describe("Login — email_not_confirmed", () => {
	let Login: AuthActionsModule["Login"]
	let LOGIN_EMAIL_NOT_CONFIRMED_MESSAGE: AuthActionsModule["LOGIN_EMAIL_NOT_CONFIRMED_MESSAGE"]
	let authReducer: AuthSliceModule["authReducer"]

	beforeAll(async () => {
		const actions = await import("@/features/auth/model/actions")
		const slice = await import("@/features/auth/model/slice")
		Login = actions.Login
		LOGIN_EMAIL_NOT_CONFIRMED_MESSAGE = actions.LOGIN_EMAIL_NOT_CONFIRMED_MESSAGE
		authReducer = slice.authReducer
	})

	const mockPost = vi.mocked(axios.post)

	beforeEach(() => {
		storage.clear()
		mockPost.mockReset()
	})

	it("маппит email_not_confirmed в EN-сообщение", async () => {
		mockPost.mockRejectedValue({
			isAxiosError: true,
			response: { data: { detail: "email_not_confirmed" }, status: 400 },
		})
		const store = configureStore({ reducer: { auth: authReducer } })
		const result = await store.dispatch(Login({ email: "user@example.com", password: "pass" }))

		expect(Login.rejected.match(result)).toBe(true)
		expect(result.payload).toBe(LOGIN_EMAIL_NOT_CONFIRMED_MESSAGE)
		expect(store.getState().auth.error).toBe(LOGIN_EMAIL_NOT_CONFIRMED_MESSAGE)
		expect(result.payload).not.toBe("email_not_confirmed")
	})

	it("неверный пароль подтверждённого — Invalid login or password.", async () => {
		mockPost.mockRejectedValue({
			isAxiosError: true,
			response: {
				data: { detail: "Проверьте корректность введённых данных и попробуйте ещё раз." },
				status: 400,
			},
		})
		const store = configureStore({ reducer: { auth: authReducer } })
		const result = await store.dispatch(Login({ email: "confirmed@example.com", password: "wrong" }))

		expect(Login.rejected.match(result)).toBe(true)
		expect(result.payload).toBe("Invalid login or password.")
	})

	it("429 — rate limit без изменений", async () => {
		mockPost.mockRejectedValue({
			isAxiosError: true,
			response: { data: { detail: "Too many requests" }, status: 429 },
		})
		const store = configureStore({ reducer: { auth: authReducer } })
		const result = await store.dispatch(Login({ email: "user@example.com", password: "pass" }))

		expect(result.payload).toBe("Too many login attempts. Try again in an hour.")
	})
})