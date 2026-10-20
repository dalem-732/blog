import { createSlice, type PayloadAction } from "@reduxjs/toolkit"
import type { NotificationState, InboxResponse, NotificationItem } from "./types"

const initialState: NotificationState = {
	items: [],
	unreadCount: 0,
	total: 0,
	isLoading: false,
	error: null,
}

const notificationSlice = createSlice({
	name: "notifications",
	initialState,
	reducers: {
		fetchInboxStart(state) {
			state.isLoading = true
			state.error = null
		},
		fetchInboxSuccess(state, action: PayloadAction<InboxResponse>) {
			state.items = action.payload.items
			state.unreadCount = action.payload.unread_count
			state.total = action.payload.total
			state.isLoading = false
			state.error = null
		},
		fetchInboxFailure(state, action: PayloadAction<string>) {
			state.isLoading = false
			state.error = action.payload
		},
		markAllReadSuccess(state, action: PayloadAction<{ unread_count: number }>) {
			state.unreadCount = action.payload.unread_count
			state.items = state.items.map(item => ({ ...item, is_read: true }))
		},
		markSingleReadSuccess(
			state,
			action: PayloadAction<{ notification: NotificationItem; unread_count: number }>,
		) {
			const index = state.items.findIndex(i => i.id === action.payload.notification.id)
			if (index !== -1) {
				state.items[index] = action.payload.notification
			}
			state.unreadCount = action.payload.unread_count
		},
		notificationReceived(
			state,
			action: PayloadAction<{ notification: NotificationItem; unread_count: number }>,
		) {
			state.unreadCount = action.payload.unread_count
			const exists = state.items.some(item => item.id === action.payload.notification.id)
			if (!exists) {
				state.items.unshift(action.payload.notification)
				state.total += 1
			}
		},
		unreadCountUpdated(state, action: PayloadAction<number>) {
			state.unreadCount = action.payload
		},
		resetNotifications() {
			return initialState
		},
	},
})

export const {
	fetchInboxStart,
	fetchInboxSuccess,
	fetchInboxFailure,
	markAllReadSuccess,
	markSingleReadSuccess,
	notificationReceived,
	unreadCountUpdated,
	resetNotifications,
} = notificationSlice.actions

export const notificationReducer = notificationSlice.reducer