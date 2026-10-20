// src/entities/user-chat/model/mapChatWsError.ts
interface ErrorPattern {
	test: (message: string) => boolean
	text: string
}

const ERROR_PATTERNS: ErrorPattern[] = [
	{
		test: (m) => /empty/i.test(m) || /пуст/i.test(m),
		text: "Message cannot be empty.",
	},
	{
		test: (m) => /too long/i.test(m) || /длин/i.test(m) || /максимум/i.test(m),
		text: "Message is too long (maximum 1000 characters).",
	},
	{
		test: (m) => /rate limit/i.test(m) || /лимит/i.test(m) || /превышен/i.test(m),
		text: "Too many messages. Please wait a moment.",
	},
	{
		test: (m) => /toxic/i.test(m) || /moderat/i.test(m) || /модерац/i.test(m) || /токсич/i.test(m),
		text: "This message could not be sent.",
	},
	{
		test: (m) => /sign in/i.test(m) || /войдите/i.test(m) || /аккаунт/i.test(m) || /token required/i.test(m),
		text: "Sign in to join the chat.",
	},
	{
		test: (m) => /cannot delete/i.test(m) || /no.*permission/i.test(m) || /прав.*(удал)/i.test(m),
		text: "You cannot delete this message.",
	},
]

const FALLBACK_ERROR_TEXT = "Could not send message. Please try again."

export const mapChatWsError = (rawMessage: string | undefined | null): string => {
	if (!rawMessage) {
		return FALLBACK_ERROR_TEXT
	}
	const matched = ERROR_PATTERNS.find(({ test }) => test(rawMessage))
	return matched ? matched.text : FALLBACK_ERROR_TEXT
}