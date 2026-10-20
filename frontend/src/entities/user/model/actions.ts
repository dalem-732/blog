import { createAsyncThunk } from "@reduxjs/toolkit"
import { logout } from "@/features/auth/model/slice"
import type { RootState } from "@/app/store/config"
import { syncPostAuthorUsername } from "@/entities/post/model/slice"
import type { IUser } from "./types"
import { errorUsers, fetchingUsers, loadingUser, resetUser } from "./slice"
import { privateApi, SessionExpiredError } from "@/shared/api/config"
import { mapAvatarUploadApiError } from "@/features/avatar-upload"
import { getAxiosErrorDetail, getAxiosErrorStatus } from "@/shared/api/axios-error"
import { mapDeleteAccountApiError } from "./map-delete-account-api-error" 
import { mapPasswordChangeApiError } from "./map-password-change-api-error"

export type ChangePasswordPayload = {
	current_password: string;
	new_password: string;
	confirm_password: string;
}

export type DeleteAccountPayload = {
	current_password: string
}

const isSessionExpired = (error: unknown) =>
	error instanceof SessionExpiredError || getAxiosErrorStatus(error) === 401

export const fetchUser = createAsyncThunk(
	"users/me",
	async (_, { dispatch, rejectWithValue }) => {
		try {
			dispatch(loadingUser(true))
			const response = await privateApi.get<IUser>(`/users/me`)
			dispatch(fetchingUsers(response.data))
			return response.data
		} catch (error) {
			if (isSessionExpired(error)) {
				dispatch(logout())
				dispatch(resetUser())
				return rejectWithValue("Session expired")
			}
			const message = getAxiosErrorDetail(error, "Failed to load profile")
			dispatch(errorUsers(message))
			return rejectWithValue(message)
		} finally {
			dispatch(loadingUser(false))
		}
	}
)

export const uploadAvatar = createAsyncThunk(
	"users/uploadAvatar",
	async (file: File, { dispatch, rejectWithValue }) => {
		try {
			dispatch(loadingUser(true))
			const formData = new FormData()
			formData.append("file", file, file.name)

			const response = await privateApi.post<IUser>("/users/me/avatar", formData, {
				headers: { "Content-Type": undefined },
				skipGlobalServerError: true,
			})

			dispatch(fetchingUsers(response.data))
			return response.data
		} catch (error) {
			if (isSessionExpired(error)) {
				dispatch(logout())
				dispatch(resetUser())
				return rejectWithValue("Session expired")
			}
			const message = mapAvatarUploadApiError(error)
			dispatch(errorUsers(message))
			return rejectWithValue(message)
		} finally {
			dispatch(loadingUser(false))
		}
	}
)

export const updateUser = createAsyncThunk(
	"users/update",
	async (
		userData: { username?: string; avatar_url?: string },
		{ dispatch, getState, rejectWithValue }
	) => {
		const previousUser = (getState() as RootState).user.user
		try {
			dispatch(loadingUser(true))
			const response = await privateApi.put<IUser>(`/users/me`, userData)
			dispatch(fetchingUsers(response.data))

			if (userData.username && previousUser && userData.username !== previousUser.username) {
				dispatch(
					syncPostAuthorUsername({
						from: previousUser.username,
						to: response.data.username,
					})
				)
			}
			return response.data
		} catch (error) {
			if (isSessionExpired(error)) {
				dispatch(logout())
				dispatch(resetUser())
				return rejectWithValue("Session expired")
			}
			const message = getAxiosErrorDetail(error, "Failed to update profile")
			dispatch(errorUsers(message))
			return rejectWithValue(message)
		} finally {
			dispatch(loadingUser(false))
		}
	}
)

export const changePassword = createAsyncThunk(
	"users/changePassword",
	async (passwordData: ChangePasswordPayload, { dispatch, rejectWithValue }) => {
		try {
			const response = await privateApi.put<{ detail: string }>(
				"/users/me/password",
				passwordData,
				{ skipGlobalServerError: true }
			)
			return response.data
		} catch (error) {
			if (isSessionExpired(error)) {
				dispatch(logout())
				dispatch(resetUser())
				return rejectWithValue("Session expired")
			}
			return rejectWithValue(mapPasswordChangeApiError(error))
		}
	}
)

export const setPassword = createAsyncThunk(
	"users/setPassword",
	async (
		{ new_password, confirm_password }: { new_password: string; confirm_password: string },
		{ dispatch, rejectWithValue }
	) => {
		try {
			const response = await privateApi.put<{ detail: string }>(
				"/users/me/set-password",
				{ new_password, confirm_password },
				{ skipGlobalServerError: true }
			)
			await dispatch(fetchUser()).unwrap()
			return response.data
		} catch (error) {
			if (isSessionExpired(error)) {
				dispatch(logout())
				dispatch(resetUser())
				return rejectWithValue("Session expired")
			}
			return rejectWithValue(mapPasswordChangeApiError(error))
		}
	}
)

export const deleteAccount = createAsyncThunk(
	"users/deleteAccount",
	async (payload: DeleteAccountPayload, { dispatch, rejectWithValue }) => {
		try {
			await privateApi.post("/users/me/deletion", payload, { skipGlobalServerError: true })
			dispatch(logout())
			dispatch(resetUser())
			return
		} catch (error) {
			if (isSessionExpired(error)) {
				dispatch(logout())
				dispatch(resetUser())
				return rejectWithValue("Session expired")
			}
			return rejectWithValue(mapDeleteAccountApiError(error))
		}
	}
)