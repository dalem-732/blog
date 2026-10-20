import { describe, it, expect } from "vitest"
import { parseChatEvent } from "@/entities/user-chat/model/parseChatEvent"

const backendMessage = (overrides: Partial<Record<string, unknown>> = {}) => ({
	id: "msg-1",
	post_id: "post-1",
	user_id: "user-1",
	username: "alice",
	avatar: null,
	message: "hello",
	timestamp: "2026-01-01T00:00:00.000Z",
	reactions: {},
	...overrides,
})

describe("parseChatEvent", () => {
	it("parses history without reversing the order (old -> new, per rpush contract)", () => {
		const raw = {
			type: "history",
			messages: [
				backendMessage({ id: "1", message: "first" }),
				backendMessage({ id: "2", message: "second" }),
				backendMessage({ id: "3", message: "third" }),
			],
		}

		const event = parseChatEvent(raw)

		expect(event.type).toBe("history")
		if (event.type !== "history") throw new Error("expected history event")
		expect(event.messages.map((m) => m.id)).toEqual(["1", "2", "3"])
		expect(event.messages.map((m) => m.text)).toEqual(["first", "second", "third"])
	})

	it("drops malformed messages from history but keeps valid ones", () => {
		const raw = {
			type: "history",
			messages: [backendMessage({ id: "1" }), { message: null }],
		}

		const event = parseChatEvent(raw)

		expect(event.type).toBe("history")
		if (event.type !== "history") throw new Error("expected history event")
		expect(event.messages).toHaveLength(1)
	})

	it("parses a live message event", () => {
		const raw = { type: "message", message: backendMessage({ id: "42" }) }

		const event = parseChatEvent(raw)

		expect(event.type).toBe("message")
		if (event.type !== "message") throw new Error("expected message event")
		expect(event.message.id).toBe("42")
	})

	it("parses a reaction broadcast for another user's id (not just the current user)", () => {
		const raw = {
			type: "reaction",
			message_id: "msg-1",
			reaction: "👍",
			user_id: "some-other-user",
		}

		const event = parseChatEvent(raw)

		expect(event).toEqual({
			type: "reaction",
			messageId: "msg-1",
			reaction: "👍",
			userId: "some-other-user",
		})
	})

	it("ignores a reaction payload without success field (new contract has none)", () => {
		const raw = {
			type: "reaction",
			message_id: "msg-1",
			reaction: "👍",
			user_id: "user-2",
			// no `success` field on purpose
		}

		const event = parseChatEvent(raw)
		expect(event.type).toBe("reaction")
	})

	it("parses a delete event", () => {
		const raw = { type: "delete", message_id: "msg-9" }

		const event = parseChatEvent(raw)

		expect(event).toEqual({ type: "delete", messageId: "msg-9" })
	})

	it("parses a profile_updated event with avatar", () => {
		const raw = {
			type: "profile_updated",
			user_id: "user-1",
			username: "NewName",
			avatar: "https://cdn.example.com/avatar-2.png",
		}

		const event = parseChatEvent(raw)

		expect(event).toEqual({
			type: "profile_updated",
			userId: "user-1",
			username: "NewName",
			avatar: "https://cdn.example.com/avatar-2.png",
		})
	})

	it("parses a profile_updated event without avatar (avatar removed)", () => {
		const raw = { type: "profile_updated", user_id: "user-1", username: "NewName" }

		const event = parseChatEvent(raw)

		expect(event).toEqual({
			type: "profile_updated",
			userId: "user-1",
			username: "NewName",
			avatar: undefined,
		})
	})

	it("returns unknown for a profile_updated payload missing required fields", () => {
		expect(parseChatEvent({ type: "profile_updated", username: "NewName" })).toEqual({ type: "unknown" })
		expect(parseChatEvent({ type: "profile_updated", user_id: "user-1" })).toEqual({ type: "unknown" })
	})

	it("parses an error event, keeping the raw (ru) text for later mapping", () => {
		const raw = { type: "error", message: "Сообщение не может быть пустым." }

		const event = parseChatEvent(raw)

		expect(event).toEqual({ type: "error", rawMessage: "Сообщение не может быть пустым." })
	})

	it("returns pong as a distinct no-op event", () => {
		expect(parseChatEvent({ type: "pong" })).toEqual({ type: "pong" })
	})

	it("returns unknown for unrecognized or malformed payloads", () => {
		expect(parseChatEvent(null)).toEqual({ type: "unknown" })
		expect(parseChatEvent({ type: "something-else" })).toEqual({ type: "unknown" })
		expect(parseChatEvent({ type: "history", messages: "not-an-array" })).toEqual({ type: "unknown" })
		expect(parseChatEvent({ type: "reaction", message_id: "1" })).toEqual({ type: "unknown" })
	})
})