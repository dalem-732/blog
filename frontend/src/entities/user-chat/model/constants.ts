// src/entities/user-chat/model/constants.ts
export const CHAT_ERROR_MESSAGES = {
	SEND_DISCONNECTED: "Can't send message. Check your connection and try again.",
	LOAD_HISTORY_FAILED: "Failed to load chat. Please check your connection and try again.",
	CONNECTION_LOST: "Connection lost. Messages can't be sent until you're back online.",
	RECONNECTING: "Connection lost. Reconnecting…",
	QUEUED: "Message queued. It will be sent when connection is restored.",
	REACTION_DISCONNECTED: "Can't add reaction. Check your connection and try again.",
	DELETE_DISCONNECTED: "Can't delete message. Check your connection and try again.",
	FAILED_TO_SEND: "Failed to send.",
	CONNECTION_ERROR: "Connection error. Please try again.",
} as const

export const CHAT_MESSAGE_MAX_LENGTH = 1000
export const RECONNECT_BASE_DELAY_MS = 1000
export const RECONNECT_MAX_DELAY_MS = 30000
export const HISTORY_TIMEOUT_MS = 10000
export const PING_INTERVAL_MS = 15000
export const PONG_TIMEOUT_MS = 8000
export const NETWORK_POLL_MS = 500