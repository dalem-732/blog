import { describe, it, expect } from "vitest"
import { mapChatWsError } from "@/entities/user-chat/model/mapChatWsError"

describe("mapChatWsError", () => {
	it("maps empty-message errors", () => {
		expect(mapChatWsError("Сообщение не может быть пустым.")).toBe("Message cannot be empty.")
	})

	it("maps too-long errors", () => {
		expect(mapChatWsError("Сообщение слишком длинное (максимум 500 символов).")).toBe(
			"Message is too long (maximum 1000 characters).",
		)
	})

	it("maps rate-limit errors", () => {
		expect(mapChatWsError("Превышен лимит сообщений")).toBe(
			"Too many messages. Please wait a moment.",
		)
	})

	it("maps moderation / toxicity errors", () => {
		expect(mapChatWsError("Сообщение отклонено модерацией")).toBe(
			"This message could not be sent.",
		)
	})

	it("maps guest-tries-to-write errors", () => {
		expect(mapChatWsError("Чтобы оставить комментарий, войдите в аккаунт")).toBe(
			"Sign in to join the chat.",
		)
	})

	it("maps no-permission-to-delete errors", () => {
		expect(mapChatWsError("Недостаточно прав для удаления сообщения")).toBe(
			"You cannot delete this message.",
		)
	})

	it("falls back to a generic message for unknown text", () => {
		expect(mapChatWsError("Какая-то новая неизвестная ошибка с бэка")).toBe(
			"Could not send message. Please try again.",
		)
	})

	it("falls back to a generic message for empty/undefined input", () => {
		expect(mapChatWsError(undefined)).toBe("Could not send message. Please try again.")
		expect(mapChatWsError("")).toBe("Could not send message. Please try again.")
	})

	it("never leaks raw Cyrillic text into the returned string", () => {
		const result = mapChatWsError("Сообщение не может быть пустым.")
		expect(/[а-яА-ЯёЁ]/.test(result)).toBe(false)
	})
})