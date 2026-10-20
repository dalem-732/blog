// tests/e2e/chat.spec.ts
import { test, expect } from "@playwright/test"
import {
	setupPostPageForChat,
	gotoPostPage,
} from "./helpers/live-chat"
import { mockCurrentUser, setAuthToken } from "./helpers/posts-list"

// Интерфейс для контроллера мок-чата
interface WindowWithMockController extends Window {
	__CHAT_MOCK_CONTROLLER?: (
		newStatus: "connected" | "disconnected" | "reconnecting" | "error" | "connecting",
		options?: { hasHistory?: boolean }
	) => void
}

test.describe("Live Chat on post page", () => {
	test("guest sees chat history and sign-in button", async ({ page }) => {
		await setupPostPageForChat(page)
		await gotoPostPage(page)

		await expect(page.getByText("This post really resonates with me!").first()).toBeVisible()

		const guestInput = page.getByRole("textbox", { name: "Sign in to join the chat" })
		await expect(guestInput).toBeVisible()
		await expect(guestInput).toHaveAttribute("readonly", "")
		await expect(guestInput).toHaveAttribute("aria-label", "Sign in to join the chat")

		const sendButton = page.getByRole("button", { name: "Send message" })
		await expect(sendButton).toBeVisible()
		await expect(sendButton).toBeDisabled()
	})

	test("authenticated user can send and receive messages", async ({ page }) => {
		await setupPostPageForChat(page)
		await setAuthToken(page)
		await mockCurrentUser(page, {
			id: "user-self",
			email: "user@example.com",
			username: "testuser",
			role: "user",
		})
		await gotoPostPage(page)

		await expect(page.getByRole("heading", { name: "Live Chat" })).toBeVisible()

		const input = page.getByPlaceholder("Write a message", { exact: true })
		await expect(input).toBeEnabled()
		await input.fill("Hello everyone!")
		await page.getByRole("button", { name: "Send message" }).click()
		await expect(page.getByText("Hello everyone!")).toBeVisible()
	})

	test("delete message works for author", async ({ page }) => {
		await setupPostPageForChat(page)
		await setAuthToken(page)
		await mockCurrentUser(page, {
			id: "user-self",
			email: "user@example.com",
			username: "testuser",
			role: "user",
		})
		await gotoPostPage(page)

		const ownMessage = page.getByText("This post really resonates with me!").nth(1)
		await expect(ownMessage).toBeVisible()

		await ownMessage.hover()
		const deleteBtn = page.locator('button[aria-label="Delete message"]').first()
		await expect(deleteBtn).toBeVisible({ timeout: 10000 })

		page.on("dialog", (dialog) => {
			expect(dialog.message()).toBe("Are you sure you want to delete this message? This cannot be undone.")
			dialog.accept()
		})

		await deleteBtn.click({ force: true })
		await expect(ownMessage).not.toBeVisible()
	})

	test("reaction sync between clients", async ({ page }) => {
		await setupPostPageForChat(page)
		await setAuthToken(page)
		await mockCurrentUser(page, {
			id: "user-self",
			email: "user@example.com",
			username: "testuser",
			role: "user",
		})
		await gotoPostPage(page)

		const reactionButton = page.locator('button:has-text("👍1")').first()
		await expect(reactionButton).toBeVisible({ timeout: 10000 })

		const addReactionBtn = page.locator('button[aria-label="Add reaction"]').first()
		await addReactionBtn.click()

		const emojiButton = page.locator('div[class*="absolute"] button:has-text("👍")').first()
		await expect(emojiButton).toBeVisible({ timeout: 5000 })
		await emojiButton.click()

		await expect(page.locator('button:has-text("👍2")').first()).toBeVisible({ timeout: 10000 })
	})

	// === НОВЫЕ ТЕСТЫ ДЛЯ DISCONNECT/OFFLINE QUEUE/BANNER ===
	test.describe("Disconnect and offline queue", () => {
		test.beforeEach(async ({ page }) => {
			// Мок-режим чата включён на уровне e2e-сборки
			// (VITE_USE_CHAT_MOCK=true в preview-with-mock.cjs).
			await setupPostPageForChat(page)
			await setAuthToken(page)
			await mockCurrentUser(page, {
				id: "user-self",
				email: "user@example.com",
				username: "testuser",
				role: "user",
			})
			await gotoPostPage(page)
			// Ждём, пока чат подключится
			await page.waitForSelector('[data-testid="chat-status"]', { state: "attached" })
			await page.waitForFunction(
				() => document.querySelector('[data-testid="chat-status"]')?.textContent === "connected"
			)
		})

		test("shows yellow banner when connection is lost", async ({ page }) => {
			await page.evaluate(() => {
				const controller = (window as WindowWithMockController).__CHAT_MOCK_CONTROLLER
				if (controller) {
					controller("disconnected")
				}
			})
			await expect(
				page.getByText("Connection lost. Messages can't be sent until you're back online.").first()
			).toBeVisible({ timeout: 5000 })
		})

		test("allows typing and queues message when disconnected", async ({ page }) => {
			await page.evaluate(() => {
				const controller = (window as WindowWithMockController).__CHAT_MOCK_CONTROLLER
				if (controller) {
					controller("disconnected")
				}
			})
			const input = page.locator('input[placeholder="Write a message"]')
			await expect(input).toBeEnabled()
			await input.fill("Queued test message")
			await page.getByRole("button", { name: "Send message" }).click()
			// Сообщение появляется с пометкой (queued)
			const queuedMessage = page.getByText("Queued test message").locator("..").filter({ hasText: "(queued)" })
			await expect(queuedMessage).toBeVisible()
		})

		test("flushes queue when connection is restored", async ({ page }) => {
			await page.evaluate(() => {
				const controller = (window as WindowWithMockController).__CHAT_MOCK_CONTROLLER
				if (controller) {
					controller("disconnected")
				}
			})
			const input = page.locator('input[placeholder="Write a message"]')
			await input.fill("Queued message for flush")
			await page.getByRole("button", { name: "Send message" }).click()
			// Ждём появления (queued)
			const queuedMessage = page.getByText("Queued message for flush").locator("..")
				.filter({ hasText: "(queued)" })
			await expect(queuedMessage).toBeVisible()

			// Восстанавливаем соединение
			await page.evaluate(() => {
				const controller = (window as WindowWithMockController).__CHAT_MOCK_CONTROLLER
				if (controller) {
					controller("connected", { hasHistory: true })
				}
			})
			// Индикатор (queued) должен исчезнуть
			await expect(queuedMessage).not.toBeVisible({ timeout: 5000 })
			// Сообщение остаётся
			await expect(page.getByText("Queued message for flush")).toBeVisible()
		})

		test("shows reconnecting banner during reconnect attempt", async ({ page }) => {
			await page.evaluate(() => {
				const controller = (window as WindowWithMockController).__CHAT_MOCK_CONTROLLER
				if (controller) {
					controller("reconnecting")
				}
			})
			await expect(page.getByText("Connection lost. Reconnecting…").first()).toBeVisible({ timeout: 5000 })
		})
	})
})
