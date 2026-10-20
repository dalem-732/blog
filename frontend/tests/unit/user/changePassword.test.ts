import { AxiosError, type InternalAxiosRequestConfig } from "axios"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import type { IUser } from "@/entities/user/model/types"

const mockPrivateApiPut = vi.hoisted(() => vi.fn())

vi.mock("@/shared/api/config", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/shared/api/config")>()

	return {
		...actual,
		privateApi: Object.assign(
			(...args: Parameters<typeof actual.privateApi>) => actual.privateApi(...args),
			actual.privateApi,
			{
				put: (...args: Parameters<typeof actual.privateApi.put>) => mockPrivateApiPut(...args),
			},
		),
	}
})

type ChangePasswordThunk = typeof import("@/entities/user/model/actions")["changePassword"]
type AuthReducer = typeof import("@/features/auth/model/slice")["authReducer"]
type UserReducer = typeof import("@/entities/user/model/slice")["userReducer"]

let changePassword: ChangePasswordThunk
let authReducer: AuthReducer
let userReducer: UserReducer

const mockUser: IUser = {
	id: "00000000-0000-0000-0000-000000000001",
	email: "user@example.com",
	username: "user",
	avatar_url: "",
	role: "user",
	is_verified: true,
	created_at: "2026-01-01T00:00:00.000Z",
}

const passwordPayload = {
	current_password: "Oldpassword1!$",
	new_password: "Abcdefghijk1!",
	confirm_password: "Abcdefghijk1!",
}

const mockConfig = { url: "/users/me/password", headers: {} } as InternalAxiosRequestConfig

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

beforeAll(async () => {
	const [{ authReducer: auth }, { userReducer: user }, { changePassword: thunk }] = await Promise.all([
		import("@/features/auth/model/slice"),
		import("@/entities/user/model/slice"),
		import("@/entities/user/model/actions"),
	])

	authReducer = auth
	userReducer = user
	changePassword = thunk
})

// Сессия — HttpOnly cookie, поэтому в preloadedState для authenticated-теста
// достаточно isAuth: true / isBootstrapping: false, никакого token больше нет.
const createStore = async () => {
	const { configureStore } = await import("@reduxjs/toolkit")

	return configureStore({
		reducer: {
			auth: authReducer,
			user: userReducer,
		},
		preloadedState: {
			auth: {
				isLoginModalOpen: false,
				isForgotPasswordModalOpen: false,
				isAuth: true,
				isBootstrapping: false,
				isLoading: false,
				error: null,
				success: null,
				protectedRoutePendingKey: null,
				protectedAuthDismissedFor: null,
				pendingRedirectPath: null,
				pendingResendEmail: null,
			},
			user: {
				user: mockUser,
				isLoading: false,
				isError: "",
			},
		},
	})
}

describe("changePassword thunk", () => {
	beforeEach(() => {
		mockPrivateApiPut.mockReset()
	})

	it("calls PUT /users/me/password and returns backend detail on success", async () => {
		mockPrivateApiPut.mockResolvedValue({
			data: { detail: "Password changed" },
			status: 200,
			statusText: "OK",
			headers: {},
			config: mockConfig,
		})

		const store = await createStore()

		const result = await store.dispatch(changePassword(passwordPayload))

		expect(changePassword.fulfilled.match(result)).toBe(true)
		expect(mockPrivateApiPut).toHaveBeenCalledWith(
			"/users/me/password",
			passwordPayload,
			{ skipGlobalServerError: true },
		)
		expect(result.payload).toEqual({ detail: "Password changed" })
	})

	it("maps wrong current password from backend to English", async () => {
		mockPrivateApiPut.mockRejectedValue(createAxiosError(400, "Неверный текущий пароль"))

		const store = await createStore()

		const result = await store.dispatch(changePassword(passwordPayload))

		expect(changePassword.rejected.match(result)).toBe(true)
		expect(result.payload).toBe("Current password is incorrect.")
		expect(store.getState().auth.isAuth).toBe(true)
	})

	it("maps same-as-current password error from backend to English", async () => {
		mockPrivateApiPut.mockRejectedValue(
			createAxiosError(400, "Новый пароль должен отличаться от текущего"),
		)

		const store = await createStore()

		const result = await store.dispatch(changePassword(passwordPayload))

		expect(changePassword.rejected.match(result)).toBe(true)
		expect(result.payload).toBe("New password must be different from your current password.")
	})

	it("logs out when session expires with 401", async () => {
		mockPrivateApiPut.mockRejectedValue(createAxiosError(401, "Unauthorized"))

		const store = await createStore()

		const result = await store.dispatch(changePassword(passwordPayload))

		expect(changePassword.rejected.match(result)).toBe(true)
		expect(result.payload).toBe("Session expired")
		expect(store.getState().auth.isAuth).toBe(false)
		expect(store.getState().user.user).toBeNull()
	})
})