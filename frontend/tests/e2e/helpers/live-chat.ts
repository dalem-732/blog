import { expect, type Locator, type Page } from "@playwright/test"
import { mockCurrentUser, setAuthToken } from "./posts-list"
import { buildFullPost, E2E_POST_ID, mockPostByIdGet, MOCK_POST_AUTHOR, waitForGetPostById } from "./post-page"

export const CHAT_PREVIEW_POST_ID = "e2e-chat-post"
export const MOBILE_VIEWPORT = { width: 375, height: 667 }
export const DESKTOP_VIEWPORT = { width: 1280, height: 800 }

export const MOCK_CHAT_MESSAGE_TEXT
	= "This post really resonates with me! I've been working on building better habits."

export function desktopChatPanel(page: Page): Locator {
	return page.locator('[data-testid="post-page"] div.md\\:sticky').first()
}

export function mobileChatOverlay(page: Page): Locator {
	return page.getByTestId("mobile-chat-overlay")
}

export async function setupPostPageForChat(page: Page) {
	// Мок-режим чата включён на уровне e2e-сборки
	// (VITE_USE_CHAT_MOCK=true в preview-with-mock.cjs).
	await mockPostByIdGet(page, E2E_POST_ID, buildFullPost())
}

export async function setupAuthenticatedPostPageForChat(page: Page) {
	await setAuthToken(page)
	await mockCurrentUser(page, MOCK_POST_AUTHOR)
	await setupPostPageForChat(page)
}

export async function gotoPostPage(page: Page) {
	await Promise.all([
		waitForGetPostById(page, E2E_POST_ID),
		page.goto(`/posts/${E2E_POST_ID}`),
	])
	await expect(page.getByTestId("post-page")).toBeVisible({ timeout: 30000 })
}

export async function openMobileChatFromPost(page: Page) {
	const commentsButton = page.getByTestId("post-page").getByRole("button").filter({ hasText: "3" })
	await expect(commentsButton).toBeVisible()
	await commentsButton.click()
	await expect(mobileChatOverlay(page)).toBeVisible()
}

export async function expectNoHorizontalOverflow(page: Page) {
	const hasOverflow = await page.evaluate(
		() => document.documentElement.scrollWidth > document.documentElement.clientWidth,
	)
	expect(hasOverflow).toBe(false)
}

export async function expectMockChatMessagesVisible(scope: Locator) {
	await expect(scope.getByText(MOCK_CHAT_MESSAGE_TEXT).first()).toBeVisible()
}
