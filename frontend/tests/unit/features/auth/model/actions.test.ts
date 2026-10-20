// @vitest-environment jsdom
import { vi } from "vitest"
import { describe, it, expect, beforeEach } from "vitest"
import { configureStore } from "@reduxjs/toolkit"
import { startSocialLogin, completeSocialLogin, Login } from "@/features/auth/model/actions"
import { authReducer } from "@/features/auth/model/slice"
import { userReducer } from "@/entities/user/model/slice"
import type { AxiosResponse, InternalAxiosRequestConfig } from "axios"

// Мокаем privateApi на уровне модуля — тогда реальный fetchUser thunk
// честно выполняется через dispatch(...).unwrap(), без наивного
// объекта-мока, который ломает thunk-цепочку в RTK.
const { mockPrivateApiGet, mockAxiosPost } = vi.hoisted(() => ({
	mockPrivateApiGet: vi.fn(),
	mockAxiosPost: vi.fn(),
}))

vi.mock("axios", async (importOriginal) => {
	const actual = await importOriginal<typeof import("axios")>()
	const axiosDefault = actual.default

	return {
		...actual,
		default: Object.assign(
			(...args: Parameters<typeof axiosDefault>) => axiosDefault(...args),
			axiosDefault,
			{
				post: (...args: Parameters<typeof axiosDefault.post>) => mockAxiosPost(...args),
			},
		),
	}
})

vi.mock("@/shared/api/config", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/shared/api/config")>()
	return {
		...actual,
		privateApi: Object.assign(
			(...args: Parameters<typeof actual.privateApi>) => actual.privateApi(...args),
			actual.privateApi,
			{
				get: (...args: Parameters<typeof actual.privateApi.get>) => mockPrivateApiGet(...args),
			},
		),
	}
})

describe("social login actions", () => {
	const mockStore = () =>
		configureStore({
			reducer: { auth: authReducer, user: userReducer },
			middleware: (getDefaultMiddleware) => getDefaultMiddleware(),
		})

	beforeEach(() => {
		mockPrivateApiGet.mockReset()
		mockAxiosPost.mockReset()
		Object.defineProperty(window, "location", {
			value: { href: "" },
			writable: true,
		})
	})

	describe("startSocialLogin", () => {
		it("redirects to the correct Yandex OAuth URL", async () => {
			const store = mockStore()
			const provider = "yandex"
			const expectedUrl = "http://localhost:8000/auth/oauth/yandex/start"

			await store.dispatch(startSocialLogin(provider))

			expect(window.location.href).toBe(expectedUrl)
		})
	})

	describe("completeSocialLogin", () => {
		it("confirms the session via GET /users/me and marks isAuth", async () => {
			const store = mockStore()
			const mockUser = { id: "1", email: "test@example.com", has_password: true }

			// Cookie-only: сессия подтверждается через GET /users/me (cookie уже
			// стоит от бэка, backend#54). Никакого access_token в JS не читается.
			mockPrivateApiGet.mockResolvedValue({
				data: mockUser,
				status: 200,
				statusText: "OK",
				headers: {},
				config: {} as InternalAxiosRequestConfig,
			} as AxiosResponse)

			await store.dispatch(completeSocialLogin())

			expect(mockPrivateApiGet).toHaveBeenCalledWith("/users/me")
			expect(store.getState().auth.isAuth).toBe(true)
			expect(store.getState().auth.isBootstrapping).toBe(false)
		})

		it("rejects with a fallback message when the session cannot be confirmed", async () => {
			const store = mockStore()

			mockPrivateApiGet.mockRejectedValue(new Error("Session expired"))

			const result = await store.dispatch(completeSocialLogin())

			expect(completeSocialLogin.rejected.match(result)).toBe(true)
			expect(result.payload).toBe("Something went wrong during social login.")
			expect(store.getState().auth.error).toBe("Something went wrong during social login.")
			expect(store.getState().auth.isAuth).toBe(false)
		})
	})
})

describe("Login (cookie-only session)", () => {
	const mockStore = () =>
		configureStore({
			reducer: { auth: authReducer, user: userReducer },
			middleware: (getDefaultMiddleware) => getDefaultMiddleware(),
		})

	beforeEach(() => {
		mockPrivateApiGet.mockReset()
		mockAxiosPost.mockReset()
	})

	it("marks isAuth only after GET /users/me confirms the session", async () => {
		const store = mockStore()
		const mockUser = { id: "1", email: "test@example.com", has_password: true }

		mockAxiosPost.mockResolvedValue({
			data: {},
			status: 200,
			statusText: "OK",
			headers: {},
			config: {} as InternalAxiosRequestConfig,
		} as AxiosResponse)
		mockPrivateApiGet.mockResolvedValue({
			data: mockUser,
			status: 200,
			statusText: "OK",
			headers: {},
			config: {} as InternalAxiosRequestConfig,
		} as AxiosResponse)

		const result = await store.dispatch(Login({ email: "user@example.com", password: "pass" }))

		expect(Login.fulfilled.match(result)).toBe(true)
		expect(mockAxiosPost).toHaveBeenCalledTimes(1)
		expect(mockPrivateApiGet).toHaveBeenCalledWith("/users/me")
		expect(store.getState().auth.isAuth).toBe(true)
		expect(store.getState().auth.isBootstrapping).toBe(false)
		expect(store.getState().user.user).toEqual(mockUser)
	})

	it("does not set isAuth when POST /auth/login succeeds but GET /users/me returns 401", async () => {
		const store = mockStore()

		mockAxiosPost.mockResolvedValue({
			data: {},
			status: 200,
			statusText: "OK",
			headers: {},
			config: {} as InternalAxiosRequestConfig,
		} as AxiosResponse)
		// Cookie не встала — сессия не подтверждена.
		mockPrivateApiGet.mockRejectedValue({
			isAxiosError: true,
			response: { status: 401, data: { detail: "Unauthorized" } },
		})

		const result = await store.dispatch(Login({ email: "user@example.com", password: "pass" }))

		expect(Login.rejected.match(result)).toBe(true)
		expect(mockPrivateApiGet).toHaveBeenCalledWith("/users/me")
		expect(store.getState().auth.isAuth).toBe(false)
		expect(store.getState().auth.error).toBe(
			"Signed in, but the session could not be confirmed. Please try again."
		)
	})
})