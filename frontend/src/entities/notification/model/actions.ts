import { createAsyncThunk } from "@reduxjs/toolkit"
import { privateApi } from "@/shared/api/config"
import type { InboxResponse, MarkAllReadResponse, MarkReadResponse } from "./types"
import {
	fetchInboxStart,
	fetchInboxSuccess,
	fetchInboxFailure,
	markAllReadSuccess,
	markSingleReadSuccess,
} from "./slice"

export const fetchInbox = createAsyncThunk(
	"notifications/fetchInbox",
	async (_, { dispatch, rejectWithValue }) => {
		try {
			dispatch(fetchInboxStart())
			const response = await privateApi.get<InboxResponse>("/notifications/inbox", {
				params: { limit: 20, offset: 0 },
			})
			dispatch(fetchInboxSuccess(response.data))
			return response.data
		} catch {
			const message = "Could not load notifications. Try again."
			dispatch(fetchInboxFailure(message))
			return rejectWithValue(message)
		}
	},
)

export const markAllRead = createAsyncThunk(
	"notifications/markAllRead",
	async (_, { dispatch, rejectWithValue }) => {
		try {
			const response = await privateApi.post<MarkAllReadResponse>("/notifications/mark-all-read")
			dispatch(markAllReadSuccess({ unread_count: response.data.unread_count }))
			await dispatch(fetchInbox())
			return response.data
		} catch {
			const message = "Failed to mark all as read."
			return rejectWithValue(message)
		}
	},
)

export const markSingleRead = createAsyncThunk(
	"notifications/markSingleRead",
	async (id: string, { dispatch }) => {
		try {
			const response = await privateApi.patch<MarkReadResponse>(`/notifications/${id}/read`)
			dispatch(markSingleReadSuccess({
				notification: response.data.notification,
				unread_count: response.data.unread_count,
			}))
		} catch {
			console.warn("Failed to mark notification as read", id)
		}
	},
)