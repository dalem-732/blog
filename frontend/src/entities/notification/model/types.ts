export interface NotificationItem {
	id: string
	title: string
	body: string | null
	created_at: string
	is_read: boolean
	url: string
	event_type?: string
}

export type NotificationConnectionStatus = "connecting" | "connected" | "disconnected" | "error"

export interface InboxResponse {
	items: NotificationItem[]
	unread_count: number
	total: number
}

export interface MarkAllReadResponse {
	updated_count: number
	unread_count: number
}

export interface MarkReadResponse {
	notification: NotificationItem
	unread_count: number
}

export interface NotificationState {
	items: NotificationItem[]
	unreadCount: number
	total: number
	isLoading: boolean
	error: string | null
}