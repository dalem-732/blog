import { describe, it, expect } from "vitest"
import { applyReactionToggle, toggleReactionOnMessage } from "@/entities/user-chat/model/toggleReaction"
import type { ChatMessage } from "@/entities/user-chat/model/types"

const makeMessage = (id: string): ChatMessage => ({
	id,
	authorId: "author-1",
	authorName: "Alice",
	text: "hi",
	timestamp: Date.now(),
	reactions: {},
})

describe("toggleReactionOnMessage", () => {
	it("adds a reaction for a user id that is not the current user (broadcast case)", () => {
		const result = toggleReactionOnMessage({}, "user-B", "👍")
		expect(result).toEqual({ "👍": ["user-B"] })
	})

	it("removes the reaction on a second toggle from the same user", () => {
		const withReaction = toggleReactionOnMessage({}, "user-B", "👍")
		const result = toggleReactionOnMessage(withReaction, "user-B", "👍")
		expect(result).toEqual({})
	})
})

describe("applyReactionToggle", () => {
	it("updates only the targeted message using the broadcasted user_id, not the local viewer's id", () => {
		const messages = [makeMessage("1"), makeMessage("2")]
		const localViewerId = "user-A"
		const broadcastUserId = "user-B"

		const result = applyReactionToggle(messages, "2", broadcastUserId, "👍")

		expect(result[0].reactions).toEqual({})
		expect(result[1].reactions).toEqual({ "👍": [broadcastUserId] })
		expect(result[1].reactions["👍"]).not.toContain(localViewerId)
	})
})