import { describe, expect, it } from "vitest"
import {
	notificationReducer,
	notificationReceived,
	unreadCountUpdated,
	resetNotifications,
} from "@/entities/notification/model/slice"
import type { NotificationItem, NotificationState } from "@/entities/notification/model/types"

const makeItem = (id: string): NotificationItem => ({
	id,
	title: `Title ${id}`,
	body: `Body ${id}`,
	created_at: "2026-06-29T12:00:00Z",
	is_read: false,
	url: `/posts/${id}`,
})

const initialState = (): NotificationState => ({
	items: [],
	unreadCount: 0,
	total: 0,
	isLoading: false,
	error: null,
})

describe("notification slice live updates", () => {
	it("notificationReceived sets unread count and prepends a new item", () => {
		const item = makeItem("notif-1")
		const state = notificationReducer(
			initialState(),
			notificationReceived({ notification: item, unread_count: 3 }),
		)

		expect(state.unreadCount).toBe(3)
		expect(state.items).toEqual([item])
		expect(state.total).toBe(1)
	})

	it("notificationReceived does not duplicate items by id", () => {
		const item = makeItem("notif-1")
		const populated = notificationReducer(
			{ ...initialState(), items: [item], total: 1, unreadCount: 1 },
			notificationReceived({ notification: item, unread_count: 2 }),
		)

		expect(populated.items).toEqual([item])
		expect(populated.total).toBe(1)
		expect(populated.unreadCount).toBe(2)
	})

	it("unreadCountUpdated updates only the badge", () => {
		const state = notificationReducer(
			{ ...initialState(), unreadCount: 5 },
			unreadCountUpdated(0),
		)

		expect(state.unreadCount).toBe(0)
	})

	it("resetNotifications clears live state", () => {
		const state = notificationReducer(
			{
				items: [makeItem("notif-1")],
				unreadCount: 2,
				total: 1,
				isLoading: false,
				error: null,
			},
			resetNotifications(),
		)

		expect(state).toEqual(initialState())
	})
})
