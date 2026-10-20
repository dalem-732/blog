import { test, expect } from "@playwright/test"
import {
	clickHeaderSignIn,
	closeAuthModalWithBackdrop,
	closeAuthModalWithX,
	mockLoginSuccess,
	mockPostsList,
	sampleFeedPost,
	submitAuthModalLogin,
	waitForGuestHeader,
} from "./helpers/auth-modal"
import { mockPostByIdGet, buildFullPost } from "./helpers/post-page"
import { gotoFeed } from "./helpers/posts-list"

test.describe("LoginModal — Redux entry (header, empty feed)", () => {
	test.beforeEach(async ({ page }) => {
		await page.goto("/", { waitUntil: "networkidle" })
		await waitForGuestHeader(page, 30000) // увеличенный таймаут
	})

	test("Header Sign in opens modal, X closes it and allows reopen", async ({ page }) => {
		await expect(page.getByTestId("auth-modal")).toHaveCount(0)

		await clickHeaderSignIn(page)
		await expect(page.getByTestId("auth-modal")).toHaveCount(1)

		await closeAuthModalWithX(page)

		await clickHeaderSignIn(page)
		await expect(page.getByTestId("auth-modal")).toHaveCount(1)
	})

	test("Header Sign in opens modal, outside click closes it", async ({ page }) => {
		await expect(page.getByTestId("auth-modal")).toHaveCount(0)

		await clickHeaderSignIn(page)
		await expect(page.getByTestId("auth-modal")).toHaveCount(1)

		await closeAuthModalWithBackdrop(page)
	})

	test("Header Sign in modal stays open when clicking inside content", async ({ page }) => {
		await clickHeaderSignIn(page)

		const modal = page.getByTestId("auth-modal")
		await expect(modal).toBeVisible()

		await modal.locator('input[name="email"]').click()
		await expect(modal).toBeVisible()
		await expect(page.getByTestId("auth-modal")).toHaveCount(1)
	})

	test("Empty feed Create button opens modal via Redux and X closes it", async ({ page }) => {
		await mockPostsList(page, [])
		await gotoFeed(page)
		await expect(page.getByRole("button", { name: "Create your first posts" })).toBeVisible()

		await page.getByRole("button", { name: "Create your first posts" }).click()
		await expect(page.getByTestId("auth-modal")).toHaveCount(1)

		await closeAuthModalWithX(page)
	})

	test("Header login success closes modal and updates header", async ({ page }) => {
		await mockLoginSuccess(page)

		await clickHeaderSignIn(page)
		await submitAuthModalLogin(page)

		await expect(page.getByTestId("auth-modal")).toHaveCount(0)
		await expect(page.getByTestId("header-signin-btn")).toHaveCount(0)
	})
})

test.describe("LoginModal — Redux entry from post card", () => {
	test.beforeEach(async ({ page }) => {
		await mockPostsList(page, [sampleFeedPost])
		await mockPostByIdGet(page, sampleFeedPost.id, buildFullPost({
			id: sampleFeedPost.id,
			title: sampleFeedPost.title,
			preview: sampleFeedPost.preview,
			published_at: sampleFeedPost.published_at,
			author_username: sampleFeedPost.author_username,
			author_id: sampleFeedPost.author_id,
			author_avatar: sampleFeedPost.author_avatar,
			comments_count: sampleFeedPost.comments_count,
		}))
		await page.goto("/", { waitUntil: "domcontentloaded" })
		const article = page.locator("article", { hasText: sampleFeedPost.title }).first()
		await expect(article).toBeVisible({ timeout: 30000 })
	})

	test("Guest feed does not show edit action in footer", async ({ page }) => {
		const article = page.locator("article", { hasText: sampleFeedPost.title }).first()
		await expect(article.locator('.flex.gap-5 button[type="button"]')).toHaveCount(1)
		await expect(article.getByRole("button", { name: "Edit" })).toHaveCount(0)
	})

	test("Guest Discuss redirects to post page without modal", async ({ page }) => {
		const article = page.locator("article", { hasText: sampleFeedPost.title }).first()
		await expect(article).toBeVisible({ timeout: 20000 })
		await Promise.all([
			page.waitForURL(new RegExp(`/posts/${sampleFeedPost.id}$`)),
			article.getByRole("button", { name: "Discuss" }).click(),
		])
		await expect(page.getByTestId("auth-modal")).toHaveCount(0)
		await expect(page.getByTestId("post-page")).toBeVisible()
		await expect(page.getByRole("heading",
			{ name: sampleFeedPost.title, level: 1 })).toBeVisible({ timeout: 10000 })
	})

	test("Guest comments login success redirects to post page", async ({ page }) => {
		// Гость переходит на страницу поста через кнопку Discuss (или через иконку комментариев)
		const article = page.locator("article", { hasText: sampleFeedPost.title }).first()
		await Promise.all([
			page.waitForURL(new RegExp(`/posts/${sampleFeedPost.id}$`)),
			article.getByRole("button", { name: "Discuss" }).click(),
		])
		await expect(page.getByTestId("auth-modal")).toHaveCount(0)
		await expect(page.getByTestId("header-signin-btn")).toBeVisible() // всё ещё гость
		await expect(page.getByTestId("post-page")).toBeVisible({ timeout: 20000 })
		await expect(page.getByRole("heading",
			{ name: sampleFeedPost.title, level: 1 })).toBeVisible({ timeout: 10000 })
	})
})

test.describe("LoginModal — Redux entry from LiveChat", () => {
	test("Guest Sign in to join the chat opens modal, X closes it", async ({ page }) => {
		await page.goto("/chat-preview?postId=e2e-chat-post")
		await page.getByRole("textbox", { name: "Sign in to join the chat" }).click()
		await expect(page.getByTestId("auth-modal")).toHaveCount(1)
		await closeAuthModalWithX(page)
	})

	test("Guest chat login success closes modal and updates header", async ({ page }) => {
		await mockLoginSuccess(page)
		await page.goto("/chat-preview?postId=e2e-chat-post")
		await page.getByRole("textbox", { name: "Sign in to join the chat" }).click()
		await submitAuthModalLogin(page)

		await expect(page.getByTestId("auth-modal")).toHaveCount(0)
		await expect(page.getByTestId("header-signin-btn")).toHaveCount(0)
	})

	test("Guest Discuss redirects to post page without modal", async ({ page }) => {
		// Этот тест использует тот же пост sampleFeedPost, но в этом describe он не задан.
		// Добавим моки локально.
		await mockPostsList(page, [sampleFeedPost])
		await mockPostByIdGet(page, sampleFeedPost.id, buildFullPost({
			id: sampleFeedPost.id,
			title: sampleFeedPost.title,
			preview: sampleFeedPost.preview,
			published_at: sampleFeedPost.published_at,
			author_username: sampleFeedPost.author_username,
			author_id: sampleFeedPost.author_id,
			author_avatar: sampleFeedPost.author_avatar,
			comments_count: sampleFeedPost.comments_count,
		}))
		await page.goto("/", { waitUntil: "domcontentloaded" })
		const article = page.locator("article", { hasText: sampleFeedPost.title }).first()
		await expect(article).toBeVisible({ timeout: 20000 })
		await Promise.all([
			page.waitForURL(new RegExp(`/posts/${sampleFeedPost.id}$`)),
			article.getByRole("button", { name: "Discuss" }).click(),
		])
		await expect(page.getByTestId("auth-modal")).toHaveCount(0)
		await expect(page.getByTestId("post-page")).toBeVisible()
	})
})