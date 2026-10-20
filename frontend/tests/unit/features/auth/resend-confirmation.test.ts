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
		},
	}
})

describe("ResendConfirmation thunk", () => {
	let ResendConfirmation: typeof import("@/features/auth/model/actions").ResendConfirmation
	let authReducer: typeof import("@/features/auth/model/slice").authReducer

	beforeAll(async () => {
		const actions = await import("@/features/auth/model/actions")
		const slice = await import("@/features/auth/model/slice")
		ResendConfirmation = actions.ResendConfirmation
		authReducer = slice.authReducer
	})

	const mockPost = vi.mocked(axios.post)

	beforeEach(() => {
		storage.clear()
		mockPost.mockReset()
	})

	it("успешно отправляет запрос", async () => {
		mockPost.mockResolvedValue({ data: { detail: "Confirmation sent" } })
		const store = configureStore({ reducer: { auth: authReducer } })
		const result = await store.dispatch(ResendConfirmation("test@example.com"))

		expect(ResendConfirmation.fulfilled.match(result)).toBe(true)
		expect(mockPost).toHaveBeenCalledWith(
			expect.stringContaining("/auth/resend-confirmation"),
			{ email: "test@example.com" },
			expect.objectContaining({
				withCredentials: true,
				skipGlobalServerError: true,
			})
		)
	})

	it("обрабатывает ошибку 'уже подтверждён' (точная строка бэка)", async () => {
		mockPost.mockRejectedValue({
			isAxiosError: true,
			response: { data: { detail: "Email уже подтверждён" }, status: 400 },
		})
		const store = configureStore({ reducer: { auth: authReducer } })
		const result = await store.dispatch(ResendConfirmation("confirmed@example.com"))

		expect(ResendConfirmation.rejected.match(result)).toBe(true)
		expect(result.payload).toBe("This email is already confirmed. You can sign in.")
		expect(store.getState().auth.error).toBe("This email is already confirmed. You can sign in.")
	})

	it("неизвестный email — 200 и success (как password-reset, без раскрытия наличия аккаунта)", async () => {
		mockPost.mockResolvedValue({
			data: { detail: "Если email зарегистрирован, письмо отправлено повторно." },
		})
		const store = configureStore({ reducer: { auth: authReducer } })
		const result = await store.dispatch(ResendConfirmation("unknown@example.com"))

		expect(ResendConfirmation.fulfilled.match(result)).toBe(true)
	})

	it("обрезает пробелы в email перед запросом", async () => {
		mockPost.mockResolvedValue({ data: { detail: "Confirmation sent" } })
		const store = configureStore({ reducer: { auth: authReducer } })
		await store.dispatch(ResendConfirmation("  spaced@example.com  "))

		expect(mockPost).toHaveBeenCalledWith(
			expect.stringContaining("/auth/resend-confirmation"),
			{ email: "spaced@example.com" },
			expect.objectContaining({
				withCredentials: true,
			})
		)
	})

	it("при пустом detail возвращает generic fallback", async () => {
		mockPost.mockRejectedValue({
			isAxiosError: true,
			response: { data: {}, status: 500 },
		})
		const store = configureStore({ reducer: { auth: authReducer } })
		const result = await store.dispatch(ResendConfirmation("user@example.com"))

		expect(ResendConfirmation.rejected.match(result)).toBe(true)
		expect(result.payload).toBe("Something went wrong. Please try again.")
	})

	it("при не-Axios ошибке возвращает generic fallback", async () => {
		mockPost.mockRejectedValue(new Error("network down"))
		const store = configureStore({ reducer: { auth: authReducer } })
		const result = await store.dispatch(ResendConfirmation("user@example.com"))

		expect(ResendConfirmation.rejected.match(result)).toBe(true)
		expect(result.payload).toBe("Something went wrong. Please try again.")
	})
})