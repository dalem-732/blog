import type { NotificationItem } from "./types"

export type NotificationStreamEvent
	= | { type: "notification.created"; notification: NotificationItem; unread_count: number }
	| { type: "unread_count.updated"; unread_count: number }
	| { type: "pong" }
	| { type: "unknown" }

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null

const parseNotificationItem = (value: unknown): NotificationItem | null => {
	if (!isRecord(value)) {
		return null
	}

	const { id, title, body, created_at, is_read, url } = value

	if (
		typeof id !== "string"
		|| typeof title !== "string"
		|| (body !== null && typeof body !== "undefined" && typeof body !== "string")
		|| typeof created_at !== "string"
		|| typeof is_read !== "boolean"
		|| typeof url !== "string"
	) {
		return null
	}

	const notification: NotificationItem = {
		id,
		title,
		body: typeof body === "string" ? body : null,
		created_at,
		is_read,
		url,
	}

	if (typeof value.event_type === "string") {
		notification.event_type = value.event_type
	}

	return notification
}

export const parseNotificationEvent = (data: unknown): NotificationStreamEvent => {
	if (!isRecord(data) || typeof data.type !== "string") {
		return { type: "unknown" }
	}

	if (data.type === "pong") {
		return { type: "pong" }
	}

	if (data.type === "unread_count.updated" && typeof data.unread_count === "number") {
		return { type: "unread_count.updated", unread_count: data.unread_count }
	}

	if (data.type === "notification.created") {
		const notification = parseNotificationItem(data.notification)
		if (notification && typeof data.unread_count === "number") {
			return {
				type: "notification.created",
				notification,
				unread_count: data.unread_count,
			}
		}
	}

	return { type: "unknown" }
}
