// src/entities/user-chat/model/types.ts
export type ChatReactions = Record<string, string[]>

export type MessageStatus = "sent" | "pending" | "failed"

export interface ChatMessage {
	id: string
	authorId: string
	authorName: string
	authorAvatar?: string
	text: string
	timestamp: number
	reactions: ChatReactions
	status?: MessageStatus
	error?: string
}

export type ConnectionStatus = "connecting" | "connected" | "disconnected" | "error" | "reconnecting"

export interface BackendChatMessage {
	id?: string
	user_id?: string
	username?: string
	avatar?: string
	message?: string
	timestamp?: string
	reactions?: ChatReactions
}

export interface QueuedMessage {
	id: string
	text: string
	status: "pending" | "failed"
	error?: string
	retryCount?: number
}