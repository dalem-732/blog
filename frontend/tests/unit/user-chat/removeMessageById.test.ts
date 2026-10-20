import { describe, it, expect } from "vitest"
import { removeMessageById } from "@/entities/user-chat/model/removeMessageById"
import type { ChatMessage } from "@/entities/user-chat/model/types"

const makeMessage = (id: string): ChatMessage => ({
	id,
	authorId: "user-1",
	authorName: "Alice",
	text: `text-${id}`,
	timestamp: Date.now(),
	reactions: {},
})

describe("removeMessageById", () => {
	it("removes the message matching the given id (delete broadcast)", () => {
		const messages = [makeMessage("1"), makeMessage("2"), makeMessage("3")]

		const result = removeMessageById(messages, "2")

		expect(result.map((m) => m.id)).toEqual(["1", "3"])
	})

	it("does not show a 'deleted' placeholder — the message is just gone", () => {
		const messages = [makeMessage("1")]

		const result = removeMessageById(messages, "1")

		expect(result).toHaveLength(0)
	})

	it("is a no-op when the id is not found", () => {
		const messages = [makeMessage("1")]

		const result = removeMessageById(messages, "does-not-exist")

		expect(result).toEqual(messages)
	})
})