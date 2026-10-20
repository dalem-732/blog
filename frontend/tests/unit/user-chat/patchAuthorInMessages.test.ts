import { describe, it, expect } from "vitest"
import { patchAuthorInMessages } from "@/entities/user-chat/model/patchAuthorInMessages"
import type { ChatMessage } from "@/entities/user-chat/model/types"

const makeMessage = (overrides: Partial<ChatMessage> = {}): ChatMessage => ({
	id: "msg-1",
	authorId: "user-1",
	authorName: "OldName",
	authorAvatar: "old-avatar.png",
	text: "hello",
	timestamp: 1_700_000_000_000,
	reactions: {},
	...overrides,
})

describe("patchAuthorInMessages", () => {
	it("updates authorName and authorAvatar for all messages matching userId", () => {
		const messages = [
			makeMessage({ id: "1", authorId: "user-1" }),
			makeMessage({ id: "2", authorId: "user-1" }),
			makeMessage({ id: "3", authorId: "user-2" }),
		]

		const result = patchAuthorInMessages(messages, {
			userId: "user-1",
			username: "NewName",
			avatar: "new-avatar.png",
		})

		expect(result[0]).toMatchObject({ authorName: "NewName", authorAvatar: "new-avatar.png" })
		expect(result[1]).toMatchObject({ authorName: "NewName", authorAvatar: "new-avatar.png" })
		// сообщение другого автора не тронуто
		expect(result[2]).toMatchObject({ authorName: "OldName", authorAvatar: "old-avatar.png" })
	})

	it("supports clearing the avatar (patch.avatar === undefined)", () => {
		const messages = [makeMessage({ authorId: "user-1", authorAvatar: "old-avatar.png" })]

		const result = patchAuthorInMessages(messages, {
			userId: "user-1",
			username: "OldName",
		})

		expect(result[0].authorAvatar).toBeUndefined()
	})

	it("returns the same array reference when nothing matches (no author with this userId)", () => {
		const messages = [makeMessage({ authorId: "user-2" })]

		const result = patchAuthorInMessages(messages, {
			userId: "user-1",
			username: "NewName",
		})

		expect(result).toBe(messages)
	})

	it("returns the same array reference when the patch is a no-op (values already match)", () => {
		const messages = [
			makeMessage({ authorId: "user-1", authorName: "SameName", authorAvatar: "same.png" }),
		]

		const result = patchAuthorInMessages(messages, {
			userId: "user-1",
			username: "SameName",
			avatar: "same.png",
		})

		expect(result).toBe(messages)
	})

	it("does not mutate the original messages array", () => {
		const original = makeMessage({ authorId: "user-1" })
		const messages = [original]

		patchAuthorInMessages(messages, { userId: "user-1", username: "NewName" })

		expect(original.authorName).toBe("OldName")
	})

	it("handles an empty messages array", () => {
		expect(patchAuthorInMessages([], { userId: "user-1", username: "NewName" })).toEqual([])
	})
})