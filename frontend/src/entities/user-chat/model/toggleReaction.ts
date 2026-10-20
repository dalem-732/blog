import type { ChatMessage, ChatReactions } from "./types"

export const toggleReactionOnMessage = (
	reactions: ChatReactions,
	userId: string,
	emoji: string,
): ChatReactions => {
	const next = { ...reactions }
	const users = [...(next[emoji] ?? [])]
	const index = users.indexOf(userId)

	if (index >= 0) {
		users.splice(index, 1)
		if (users.length === 0) {
			delete next[emoji]
		} else {
			next[emoji] = users
		}
	} else {
		next[emoji] = [...users, userId]
	}

	return next
}

export const applyReactionToggle = (
	messages: ChatMessage[],
	messageId: string,
	userId: string,
	emoji: string,
): ChatMessage[] =>
	messages.map((msg) =>
		msg.id === messageId
			? { ...msg, reactions: toggleReactionOnMessage(msg.reactions, userId, emoji) }
			: msg,
	)
