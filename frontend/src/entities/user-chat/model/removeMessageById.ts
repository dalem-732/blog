import type { ChatMessage } from "./types"

export const removeMessageById = (messages: ChatMessage[], messageId: string): ChatMessage[] =>
	messages.filter((message) => message.id !== messageId)