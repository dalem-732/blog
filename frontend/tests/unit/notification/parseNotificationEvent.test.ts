import { describe, expect, it } from "vitest"
import { parseNotificationEvent } from "@/entities/notification/model/parseNotificationEvent"

const notificationPayload = {
	id: "550e8400-e29b-41d4-a716-446655440000",
	title: "New comment on your post",
	body: "alex commented on your post.",
	created_at: "2026-06-29T12:00:00Z",
	is_read: false,
	url: "/posts/550e8400-e29b-41d4-a716-446655440001",
	event_type: "comment_on_post",
}

describe("parseNotificationEvent", () => {
	it("parses notification.created", () => {
		const event = parseNotificationEvent({
			type: "notification.created",
			notification: notificationPayload,
			unread_count: 4,
		})

		expect(event).toEqual({
			type: "notification.created",
			notification: notificationPayload,
			unread_count: 4,
		})
	})

	it("parses unread_count.updated", () => {
		const event = parseNotificationEvent({
			type: "unread_count.updated",
			unread_count: 0,
		})

		expect(event).toEqual({
			type: "unread_count.updated",
			unread_count: 0,
		})
	})

	it("parses pong", () => {
		expect(parseNotificationEvent({ type: "pong" })).toEqual({ type: "pong" })
	})

	it("returns unknown for malformed payloads", () => {
		expect(parseNotificationEvent(null)).toEqual({ type: "unknown" })
		expect(parseNotificationEvent({ type: "notification.created", unread_count: 1 })).toEqual({
			type: "unknown",
		})
	})
})
