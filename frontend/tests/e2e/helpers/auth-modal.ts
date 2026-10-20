import { expect, type Page } from "@playwright/test"
import { feedPageBody, routeFeedPostsList } from "./posts-list"

export const MOCK_AUTH_USER = {
	id: "00000000-0000-0000-0000-000000000001",
	email: "user@example.com",
	username: "user",
	role: "user",
}

const guestSignInButton = (page: Page) =>
	page.locator('[data-testid="header-signin-btn"]:visible, [data-testid="header-signin-btn-mobile"]:visible').first()

export async function waitForGuestHeader(page: Page, timeout = 20000) {
	await expect(guestSignInButton(page)).toBeVisible({ timeout })
}

export async function clickHeaderSignIn(page: Page) {
	await waitForGuestHeader(page)
	await guestSignInButton(page).click({ timeout: 20000 })
}

export async function clickHeaderNewPostDesktop(page: Page) {
	const button = page.getByTestId("header-new-post-btn").first()
	await button.waitFor({ state: "visible", timeout: 20000 })
	await button.click({ timeout: 20000 })
}

export async function clickHeaderNewPostMobile(page: Page) {
	const button = page.getByTestId("header-new-post-btn-mobile").first()
	await button.waitFor({ state: "visible", timeout: 20000 })
	await button.click({ timeout: 20000 })
}

/**
 * Cookie-модель: до логина GET /users/me должен отдавать 401 (гость),
 * после успешного POST /auth/login — 200 (сессия подтверждена).
 *
 * Если замокать /users/me сразу на 200, bootstrapSession на старте страницы
 * посчитает пользователя залогиненным и гостевой header не появится —
 * тесты, ждущие гостевое состояние до логина, упадут.
 */
export async function mockLoginSuccess(page: Page, user = MOCK_AUTH_USER) {
	let sessionActive = false
	await page.route("**/auth/login", async (route) => {
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({ access_token: "mock_access_token", refresh_token: "mock_refresh_token" }),
		})
		sessionActive = true
	})
	await page.route("**/users/me", async (route) => {
		if (!sessionActive) {
			await route.fulfill({
				status: 401,
				contentType: "application/json",
				body: JSON.stringify({ detail: "Not authenticated" }),
			})
			return
		}
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify(user),
		})
	})
}

export async function getAuthModal(page: Page) {
	const modal = page.getByTestId("auth-modal").first()
	await expect(modal).toBeVisible({ timeout: 20000 })
	return modal
}

export async function closeAuthModalWithX(page: Page) {
	const modal = await getAuthModal(page)
	await modal.getByTestId("auth-modal-close").click()
	await expect(page.getByTestId("auth-modal")).toHaveCount(0)
}

export async function closeAuthModalWithBackdrop(page: Page) {
	await getAuthModal(page)
	await page.getByTestId("auth-modal-backdrop").click({ position: { x: 8, y: 8 } })
	await expect(page.getByTestId("auth-modal")).toHaveCount(0)
}

export async function submitAuthModalLogin(
	page: Page,
	email = "user@example.com",
	password = "Abcdefghijk1!",
) {
	const modal = await getAuthModal(page)
	await modal.locator('input[name="email"]').fill(email)
	await modal.locator('input[name="password"]').fill(password)
	await modal.getByTestId("sign-in-btn").first().click({ force: true })
}

export async function mockPostsList(page: Page, posts: Array<Record<string, unknown>>) {
	await routeFeedPostsList(page, async (route) => {
		const url = new URL(route.request().url())

		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: feedPageBody(posts, url),
		})
	})
}

export const sampleFeedPost = {
	id: "post-modal-entry",
	title: "Login modal entry post",
	preview: "Preview for login modal e2e",
	published_at: "2026-04-22T16:34:06.388242Z",
	author_username: "author-b",
	author_id: "00000000-0000-0000-0000-0000000000b2",
	author_avatar: "https://placehold.co/40x40",
	comments_count: 2,
	image_urls: [],
}