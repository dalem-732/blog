// src/entities/user-chat/model/parseChatEvent.ts

import type { BackendChatMessage, ChatMessage } from "./types"
import { mapBackendMessage } from "./mapBackendMessage"

export type ChatWsEvent
	= | { type: "history"; messages: ChatMessage[] }
	| { type: "message"; message: ChatMessage }
	| { type: "reaction"; messageId: string; reaction: string; userId: string }
	| { type: "delete"; messageId: string }
	| { type: "profile_updated"; userId: string; username: string; avatar?: string }
	| { type: "error"; rawMessage: string }
	| { type: "pong" }
	| { type: "unknown" }

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null

export const parseChatEvent = (raw: unknown): ChatWsEvent => {
	if (!isRecord(raw)) {
		return { type: "unknown" }
	}

	switch (raw.type) {
		case "history": {
			if (!Array.isArray(raw.messages)) {
				return { type: "unknown" }
			}
			const messages = raw.messages
				.map((item) => mapBackendMessage(item as BackendChatMessage))
				.filter((message): message is ChatMessage => message != null)
			return { type: "history", messages }
		}

		case "message": {
			if (!isRecord(raw.message)) {
				return { type: "unknown" }
			}
			const message = mapBackendMessage(raw.message as BackendChatMessage)
			return message ? { type: "message", message } : { type: "unknown" }
		}

		case "reaction": {
			if (
				typeof raw.message_id !== "string"
        || typeof raw.reaction !== "string"
        || typeof raw.user_id !== "string"
			) {
				return { type: "unknown" }
			}
			return {
				type: "reaction",
				messageId: raw.message_id,
				reaction: raw.reaction,
				userId: raw.user_id,
			}
		}

		case "delete": {
			if (typeof raw.message_id !== "string") {
				return { type: "unknown" }
			}
			return { type: "delete", messageId: raw.message_id }
		}

		case "profile_updated": {
			if (typeof raw.user_id !== "string" || typeof raw.username !== "string") {
				return { type: "unknown" }
			}
			return {
				type: "profile_updated",
				userId: raw.user_id,
				username: raw.username,
				avatar: typeof raw.avatar === "string" ? raw.avatar : undefined,
			}
		}

		case "error": {
			const rawMessage = typeof raw.message === "string" ? raw.message : ""
			return { type: "error", rawMessage }
		}

		case "pong":
			return { type: "pong" }

		default:
			return { type: "unknown" }
	}
}