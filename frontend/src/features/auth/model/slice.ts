import { createSlice, type PayloadAction } from "@reduxjs/toolkit"
import type { IAuth } from "./types"
import { Register, Login } from "./actions"

const initialState: IAuth = {
	isLoginModalOpen: false,
	isForgotPasswordModalOpen: false,
	isAuth: false,
	isBootstrapping: true,
	isLoading: false,
	error: null,
	success: null,
	protectedRoutePendingKey: null,
	protectedAuthDismissedFor: null,
	pendingRedirectPath: null,
	pendingResendEmail: null,
}

export const authSlice = createSlice({
	name: "auth",
	initialState,
	reducers: {
		setLoading: (state, action: PayloadAction<boolean>) => {
			state.isLoading = action.payload
			state.error = null
			state.success = null
		},
		setError: (state, action: PayloadAction<string | null>) => {
			state.error = action.payload
			state.isLoading = false
			state.success = null
		},
		setSuccess: (state, action: PayloadAction<string | null>) => {
			state.success = action.payload
			state.isLoading = false
			state.error = null
		},
		// Session established: login, social login, or restored on reload
		// via GET /users/me. No token is ever stored client-side - the
		// session lives entirely in the HttpOnly cookie set by the backend.
		setSessionActive: (state) => {
			state.isAuth = true
			state.isBootstrapping = false
			state.isLoading = false
			state.error = null
			state.success = null
			state.protectedRoutePendingKey = null
			state.protectedAuthDismissedFor = null
			state.pendingRedirectPath = null
			state.pendingResendEmail = null
		},
		// The initial bootstrap check finished and found no valid session
		// (guest). isAuth stays false.
		setBootstrapped: (state) => {
			state.isBootstrapping = false
		},
		logout: (state) => {
			state.isAuth = false
			state.isBootstrapping = false
			state.isLoading = false
			state.error = null
			state.success = null
			state.protectedRoutePendingKey = null
			state.protectedAuthDismissedFor = null
			state.pendingRedirectPath = null
			state.pendingResendEmail = null
		},
		setIsOpenModal: (state, action: PayloadAction<boolean>) => {
			state.isLoginModalOpen = action.payload
		},
		setProtectedRoutePendingKey: (state, action: PayloadAction<string | null>) => {
			state.protectedRoutePendingKey = action.payload
		},
		setProtectedAuthDismissedFor: (state, action: PayloadAction<string | null>) => {
			state.protectedAuthDismissedFor = action.payload
		},
		dismissProtectedAuthModal: (state) => {
			if (state.protectedRoutePendingKey) {
				state.protectedAuthDismissedFor = state.protectedRoutePendingKey
			}
			state.isLoginModalOpen = false
			state.protectedRoutePendingKey = null
			state.pendingRedirectPath = null
		},
		setIsForgotPasswordModalOpen: (state, action: PayloadAction<boolean>) => {
			state.isForgotPasswordModalOpen = action.payload
		},

		setPendingRedirectPath: (state, action: PayloadAction<string | null>) => {
			state.pendingRedirectPath = action.payload
		},
		setPendingResendEmail: (state, action: PayloadAction<string | null>) => {
			state.pendingResendEmail = action.payload
		},
	},
	extraReducers: (builder) => {
		builder
			.addCase(Register.fulfilled, (state) => {
				state.success = "Registration successful! Check your email for confirmation."
				state.isLoading = false
				state.error = null
			})
			.addCase(Login.fulfilled, (state) => {
				state.isLoading = false
				state.error = null
				state.success = null
			})
	}
})

export const {
	setLoading,
	setError,
	setSuccess,
	setSessionActive,
	setBootstrapped,
	logout,
	setIsOpenModal,
	setIsForgotPasswordModalOpen,
	setProtectedRoutePendingKey,
	setProtectedAuthDismissedFor,
	dismissProtectedAuthModal,
	setPendingRedirectPath,
	setPendingResendEmail,
} = authSlice.actions
export const authReducer = authSlice.reducer