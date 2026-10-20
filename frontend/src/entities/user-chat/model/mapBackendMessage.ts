import type { BackendChatMessage, ChatMessage, ChatReactions } from "./types"

const normalizeReactions = (reactions: ChatReactions | undefined): ChatReactions => {
	if (!reactions || typeof reactions !== "object") {
		return {}
	}
	return reactions
}

export const mapBackendMessage = (raw: BackendChatMessage): ChatMessage | null => {
	const id = raw.id
	const text = raw.message
	if (!id || text == null) {
		return null
	}

	const timestamp = raw.timestamp ? Date.parse(raw.timestamp) : Date.now()

	return {
		id,
		authorId: raw.user_id ?? "",
		authorName: raw.username ?? "Unknown",
		authorAvatar: raw.avatar || undefined,
		text,
		timestamp: Number.isNaN(timestamp) ? Date.now() : timestamp,
		reactions: normalizeReactions(raw.reactions),
	}
}
