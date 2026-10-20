import { AxiosError, type InternalAxiosRequestConfig } from "axios"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import type { IUser } from "@/entities/user/model/types"

const mockPrivateApiPost = vi.hoisted(() => vi.fn())

vi.mock("@/shared/api/config", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/shared/api/config")>()

	return {
		...actual,
		privateApi: Object.assign(
			(...args: Parameters<typeof actual.privateApi>) => actual.privateApi(...args),
			actual.privateApi,
			{
				post: (...args: Parameters<typeof actual.privateApi.post>) => mockPrivateApiPost(...args),
			},
		),
	}
})

type DeleteAccountThunk = typeof import("@/entities/user/model/actions")["deleteAccount"]
type AuthReducer = typeof import("@/features/auth/model/slice")["authReducer"]
type UserReducer = typeof import("@/entities/user/model/slice")["userReducer"]

let deleteAccount: DeleteAccountThunk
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

const deletePayload = {
	current_password: "Oldpassword1!$",
}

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

beforeAll(async () => {
	const [{ authReducer: auth }, { userReducer: user }, { deleteAccount: thunk }] = await Promise.all([
		import("@/features/auth/model/slice"),
		import("@/entities/user/model/slice"),
		import("@/entities/user/model/actions"),
	])

	authReducer = auth
	userReducer = user
	deleteAccount = thunk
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

describe("deleteAccount thunk", () => {
	beforeEach(() => {
		mockPrivateApiPost.mockReset()
	})

	it("calls POST /users/me/deletion and clears session on success", async () => {
		mockPrivateApiPost.mockResolvedValue({
			data: undefined,
			status: 204,
			statusText: "No Content",
			headers: {},
			config: mockConfig,
		})

		const store = await createStore()

		const result = await store.dispatch(deleteAccount(deletePayload))

		expect(deleteAccount.fulfilled.match(result)).toBe(true)
		expect(mockPrivateApiPost).toHaveBeenCalledWith(
			"/users/me/deletion",
			deletePayload,
			{ skipGlobalServerError: true },
		)
		expect(store.getState().auth.isAuth).toBe(false)
		expect(store.getState().user.user).toBeNull()
	})

	it("maps wrong current password from backend to English", async () => {
		mockPrivateApiPost.mockRejectedValue(createAxiosError(400, "Неверный текущий пароль"))

		const store = await createStore()

		const result = await store.dispatch(deleteAccount(deletePayload))

		expect(deleteAccount.rejected.match(result)).toBe(true)
		expect(result.payload).toBe("Current password is incorrect.")
		expect(store.getState().auth.isAuth).toBe(true)
	})

	it("logs out when session expires with 401", async () => {
		mockPrivateApiPost.mockRejectedValue(createAxiosError(401, "Unauthorized"))

		const store = await createStore()

		const result = await store.dispatch(deleteAccount(deletePayload))

		expect(deleteAccount.rejected.match(result)).toBe(true)
		expect(result.payload).toBe("Session expired")
		expect(store.getState().auth.isAuth).toBe(false)
		expect(store.getState().user.user).toBeNull()
	})
})