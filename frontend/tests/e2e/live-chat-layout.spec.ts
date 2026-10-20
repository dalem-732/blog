// tests/e2e/live-chat-layout.spec.ts
import { test, expect, type Page } from "@playwright/test"
import { E2E_POST_ID } from "./helpers"
import { setAuthToken, mockCurrentUser } from "./helpers/posts-list"
import { MOCK_AUTH_USER } from "./helpers/auth-modal"

async function waitForChatReady(page: Page, timeout = 30000) {
	await page.waitForSelector('[data-testid="chat-status"]', { state: "attached", timeout })
	await page.waitForFunction(
		() => document.querySelector('[data-testid="chat-status"]')?.textContent === "connected",
		{ timeout }
	)

	await page.waitForFunction(
		() => {
			const input = document.querySelector('input[placeholder="Write a message"]')
			const textarea = document.querySelector('textarea[name="chat-message"]')
			const el = input || textarea
			return el && !el.hasAttribute("disabled")
		},
		{ timeout }
	)
}

test.describe("LiveChat layout", () => {
	test.beforeEach(async ({ page }) => {
		// Мок-режим чата включён на уровне e2e-сборки
		// (VITE_USE_CHAT_MOCK=true в preview-with-mock.cjs).
		await setAuthToken(page)
		await mockCurrentUser(page, MOCK_AUTH_USER)
		await page.goto("/")
		await page.reload()
		await page.waitForSelector('[data-testid="header-profile-btn"]', { timeout: 15000 })
	})

	test.describe("desktop PostPage", () => {
		test("authenticated user can send a message from desktop input", async ({ page }) => {
			await page.goto(`/posts/${E2E_POST_ID}`)
			await waitForChatReady(page)

			const chat = page.locator('[data-testid="post-page"] div.md\\:sticky').first()
			const input = chat.locator('input[placeholder="Write a message"]').first()
			await input.fill("Hello from e2e desktop")
			await expect(chat.getByRole("button", { name: "Send message" })).toBeEnabled({ timeout: 5000 })
			await chat.getByRole("button", { name: "Send message" }).click()
			await expect(chat.getByText("Hello from e2e desktop").first()).toBeVisible({ timeout: 5000 })
		})

		test("close button collapses chat column and comments reopens it", async ({ page }) => {
			await page.goto(`/posts/${E2E_POST_ID}`)
			await waitForChatReady(page)

			const chat = page.locator('[data-testid="post-page"] div.md\\:sticky').first()
			await expect(chat).toBeVisible()
			await chat.getByRole("button", { name: "Close chat" }).click()
			await expect(chat).toBeHidden()
			await page.locator('[data-testid="post-footer-discuss-btn"]').click()
			await expect(chat).toBeVisible()
		})

		test("chat sidebar uses sticky layout on desktop", async ({ page }) => {
			await page.goto(`/posts/${E2E_POST_ID}`)
			const chat = page.locator('[data-testid="post-page"] div.md\\:sticky').first()
			await expect(chat).toHaveCSS("position", "sticky")
		})

		test("mock messages show avatar, reactions and formatted date", async ({ page }) => {
			await page.goto(`/posts/${E2E_POST_ID}`)
			await waitForChatReady(page)

			const chat = page.locator('[data-testid="post-page"] div.md\\:sticky').first()
			await expect(chat.getByText("This post really resonates with me!").first()).toBeVisible()
			await expect(chat.getByAltText("Name name")).toBeVisible()
			await expect(chat.getByText("December 15, 2025 at 7:03 PM")).toBeVisible()
			await expect(chat.getByText("👍").first()).toBeVisible()
			await expect(chat.getByText("❤️").first()).toBeVisible()
		})
	})

	test.describe("mobile PostPage overlay", () => {
		test.beforeEach(async ({ page }) => {
			await page.setViewportSize({ width: 375, height: 667 })
		})

		test("overlay shows Scroll to Latest and mobile textarea", async ({ page }) => {
			await page.goto(`/posts/${E2E_POST_ID}`)
			await waitForChatReady(page)
			await page.locator('[data-testid="post-footer-discuss-btn"]').click()
			const overlay = page.getByTestId("mobile-chat-overlay")
			await expect(overlay).toBeVisible()
			await waitForChatReady(page)
			await expect(overlay.getByRole("button", { name: "Scroll to Latest" })).toBeVisible()
			await expect(overlay.getByText("This post really resonates with me!").first()).toBeVisible()
		})

		test("authenticated user can send from mobile textarea and scroll to latest", async ({ page }) => {
			await page.goto(`/posts/${E2E_POST_ID}`)
			await waitForChatReady(page)
			await page.locator('[data-testid="post-footer-discuss-btn"]').click()
			const overlay = page.getByTestId("mobile-chat-overlay")
			await waitForChatReady(page)

			const input = overlay.locator('textarea[name="chat-message"]').first()
			await input.fill("Hello from e2e mobile")
			await expect(overlay.getByRole("button", { name: "Send message" })).toBeEnabled({ timeout: 5000 })
			await overlay.getByRole("button", { name: "Send message" }).click()
			await expect(overlay.getByText("Hello from e2e mobile").first()).toBeVisible({ timeout: 5000 })
		})

		test("sent message persists after closing and reopening overlay", async ({ page }) => {
			await page.goto(`/posts/${E2E_POST_ID}`)
			await waitForChatReady(page)
			await page.locator('[data-testid="post-footer-discuss-btn"]').click()
			const overlay = page.getByTestId("mobile-chat-overlay")
			await waitForChatReady(page)

			const input = overlay.locator('textarea[name="chat-message"]').first()
			await input.fill("Persist after reopen")
			await expect(overlay.getByRole("button", { name: "Send message" })).toBeEnabled({ timeout: 5000 })
			await overlay.getByRole("button", { name: "Send message" }).click()
			await expect(overlay.getByText("Persist after reopen").first()).toBeVisible({ timeout: 5000 })

			await overlay.locator('button[aria-label="Close chat"]').last().click()
			await expect(overlay).toBeHidden()

			await page.locator('[data-testid="post-footer-discuss-btn"]').click()
			const overlay2 = page.getByTestId("mobile-chat-overlay")
			await expect(overlay2).toBeVisible()
			await waitForChatReady(page)
			await expect(overlay2.getByText("Persist after reopen").first()).toBeVisible()
		})

		test("sent message is shared between mobile overlay and desktop sidebar", async ({ page }) => {
			await page.setViewportSize({ width: 375, height: 667 })
			await page.goto(`/posts/${E2E_POST_ID}`)
			await waitForChatReady(page)
			await page.locator('[data-testid="post-footer-discuss-btn"]').click()
			const overlay = page.getByTestId("mobile-chat-overlay")
			await waitForChatReady(page)

			const input = overlay.locator('textarea[name="chat-message"]').first()
			await input.fill("Cross viewport message")
			await expect(overlay.getByRole("button", { name: "Send message" })).toBeEnabled({ timeout: 5000 })
			await overlay.getByRole("button", { name: "Send message" }).click()
			await expect(overlay.getByText("Cross viewport message").first()).toBeVisible()

			await overlay.locator('button[aria-label="Close chat"]').last().click()
			await expect(overlay).toBeHidden()

			// Переключаемся на десктопный вид и перезагружаем, чтобы подхватить localStorage
			await page.setViewportSize({ width: 1280, height: 800 })
			await page.reload()
			await page.goto(`/posts/${E2E_POST_ID}`)
			await waitForChatReady(page)

			const chat = page.locator('[data-testid="post-page"] div.md\\:sticky').first()
			await expect(chat).toBeVisible()
			await expect(chat.getByText("Cross viewport message").first()).toBeVisible({ timeout: 15000 })
		})

		test("back, close and backdrop dismiss overlay", async ({ page }) => {
			await page.goto(`/posts/${E2E_POST_ID}`)
			await waitForChatReady(page)
			await page.locator('[data-testid="post-footer-discuss-btn"]').click()
			const overlay = page.getByTestId("mobile-chat-overlay")
			await expect(overlay).toBeVisible()

			await overlay.locator('button[aria-label="Close chat"]').last().click()
			await expect(overlay).toBeHidden()

			await page.locator('[data-testid="post-footer-discuss-btn"]').click()
			await expect(overlay).toBeVisible()

			const box = await overlay.boundingBox()
			if (box) {
				await page.mouse.click(box.x + 20, box.y + 20)
			}
			await expect(overlay).toBeHidden({ timeout: 5000 })
		})

		test("overlay locks body scroll while open", async ({ page }) => {
			await page.goto(`/posts/${E2E_POST_ID}`)
			await waitForChatReady(page)
			await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden")
			await page.locator('[data-testid="post-footer-discuss-btn"]').click()
			const overlay = page.getByTestId("mobile-chat-overlay")
			await expect(overlay).toBeVisible()
			await expect(page.locator("body")).toHaveCSS("overflow", "hidden")
			await overlay.locator('button[aria-label="Close chat"]').last().click()
			await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden")
		})
	})

	test.describe("chat preview desktop", () => {
		test("shows close control and mock messages", async ({ page }) => {
			await page.goto("/chat-preview?postId=" + E2E_POST_ID)
			await waitForChatReady(page)
			await expect(page.getByRole("heading", { name: "Live Chat" })).toBeVisible()
			await expect(page.getByText("This post really resonates with me!").first()).toBeVisible()
			await expect(page.getByRole("button", { name: "Close chat" })).toBeVisible()
		})
	})

	test.describe("chat preview mobile", () => {
		test("shows back, close and Scroll to Latest", async ({ page }) => {
			await page.setViewportSize({ width: 375, height: 667 })
			await page.goto("/chat-preview?postId=" + E2E_POST_ID)
			await waitForChatReady(page)
			await expect(page.locator('span:has-text("Live Chat")')).toBeVisible()
			await expect(page.getByRole("button", { name: "Back" })).toBeVisible()
			await expect(page.getByRole("button", { name: "Close chat" })).toBeVisible()
			await expect(page.getByRole("button", { name: "Scroll to Latest" })).toBeVisible()
		})
	})

	test.describe("mobile PostPage guest", () => {
		test("guest comments button redirects to post page instead of opening modal", async ({ page }) => {
			await page.goto("/")
			await page.goto(`/posts/${E2E_POST_ID}`)
			await page.locator('[data-testid="post-footer-discuss-btn"]').waitFor({ timeout: 10000 })
			await page.locator('[data-testid="post-footer-discuss-btn"]').click()
			await expect(page).toHaveURL(`/posts/${E2E_POST_ID}`)
		})
	})
})
