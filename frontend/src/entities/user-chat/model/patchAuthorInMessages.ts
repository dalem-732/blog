// src/entities/user-chat/model/patchAuthorInMessages.ts

import type { ChatMessage } from "./types"

export interface AuthorProfilePatch {
	userId: string
	username: string
	avatar?: string
}

/**
 * Обновляет authorName/authorAvatar у всех сообщений заданного пользователя.
 * Используется как для обработки WS-события `profile_updated` (другие участники),
 * так и для локального оптимистичного патча своих сообщений (см. useUserChat).
 *
 * Возвращает исходный массив (тот же референс), если патчить нечего —
 * чтобы не вызывать лишний ре-рендер setState.
 */
export const patchAuthorInMessages = (
	messages: ChatMessage[],
	patch: AuthorProfilePatch,
): ChatMessage[] => {
	let changed = false

	const next = messages.map((message) => {
		if (message.authorId !== patch.userId) {
			return message
		}
		if (message.authorName === patch.username && message.authorAvatar === patch.avatar) {
			return message
		}
		changed = true
		return { ...message, authorName: patch.username, authorAvatar: patch.avatar }
	})

	return changed ? next : messages
}