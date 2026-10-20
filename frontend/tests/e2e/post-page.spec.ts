// tests/e2e/post-page.spec.ts
import { test, expect } from "@playwright/test"
import {
	mockCurrentUser,
	mockPostsApi,
	setAuthToken,
	adminUser,
	gotoFeed,
	waitForFeedPostsGet,
	waitForUsersMeGet,
} from "./helpers/posts-list"
import {
	buildFullPost,
	E2E_FEED_POST,
	E2E_MISSING_POST_ID,
	E2E_POST_ID,
	mockPostByIdError,
	mockPostByIdGet,
	mockPostByIdGetAndDelete,
	mockPostLikeMutations,
	MOCK_POST_AUTHOR,
	waitForGetPostById,
} from "./helpers/post-page"

const fullPost = buildFullPost()

const nonOwnerUser = {
	id: "00000000-0000-0000-0000-0000000000a1",
	email: "user-a@example.com",
	username: "user-a",
	role: "user",
}

test.describe("PostsList — feed navigation to post page", () => {
	test.beforeEach(async ({ page }) => {
		// Мок-режим чата включён на уровне e2e-сборки
		// (VITE_USE_CHAT_MOCK=true в preview-with-mock.cjs).
		await mockPostsApi(page, [E2E_FEED_POST])
		await mockPostByIdGet(page, E2E_POST_ID, fullPost)
		await gotoFeed(page)
		await expect(page.locator("article", { hasText: E2E_FEED_POST.title }).first()).toBeVisible()
	})

	test("feed does not show inline Live Chat panel", async ({ page }) => {
		await expect(page.getByRole("heading", { name: "Live Chat" })).toHaveCount(0)
		await expect(page.getByLabel("Close chat")).toHaveCount(0)
	})

	test("guest clicks post title and opens /posts/:id without auth modal", async ({ page }) => {
		const article = page.locator("article", { hasText: E2E_FEED_POST.title }).first()
		const titleLink = article.getByRole("link", { name: E2E_FEED_POST.title })

		await Promise.all([
			page.waitForURL(new RegExp(`/posts/${E2E_POST_ID}$`)),
			waitForGetPostById(page, E2E_POST_ID),
			titleLink.click(),
		])

		await expect(page.getByTestId("auth-modal")).toHaveCount(0)
		await expect(page.getByTestId("post-page")).toBeVisible()
		await expect(page.getByRole("heading", { name: E2E_FEED_POST.title, level: 1 })).toBeVisible()
	})

	test("guest clicks preview and opens /posts/:id", async ({ page }) => {
		await mockPostsApi(page, [E2E_FEED_POST])
		await mockPostByIdGet(page, E2E_POST_ID, fullPost)

		await gotoFeed(page)

		const article = page.locator("article", { hasText: E2E_FEED_POST.title }).first()

		await Promise.all([
			page.waitForURL(new RegExp(`/posts/${E2E_POST_ID}$`)),
			waitForGetPostById(page, E2E_POST_ID),
			article.getByText(E2E_FEED_POST.preview).click(),
		])

		await expect(page.getByTestId("post-page")).toBeVisible({ timeout: 20000 })
		await expect(page.getByRole("heading", { name: E2E_FEED_POST.title, level: 1 })).toBeVisible()
	})

	test("guest Discuss redirects to post page without modal", async ({ page }) => {
		const article = page.locator("article", { hasText: E2E_FEED_POST.title }).first()
		await expect(article).toBeVisible({ timeout: 20000 })
		await Promise.all([
			page.waitForURL(new RegExp(`/posts/${E2E_POST_ID}$`)),
			article.getByRole("button", { name: "Discuss" }).click(),
		])
		await expect(page.getByTestId("auth-modal")).toHaveCount(0)
		await page.waitForURL(new RegExp(`/posts/${E2E_POST_ID}$`))
		await expect(page.getByTestId("post-page")).toBeVisible({ timeout: 20000 })
		await expect(page.getByRole("heading", { name: E2E_FEED_POST.title, level: 1 })).toBeVisible()
	})

	test("authenticated Discuss opens /posts/:id", async ({ page }) => {
		await setAuthToken(page)
		await mockCurrentUser(page, MOCK_POST_AUTHOR)
		await Promise.all([
			waitForFeedPostsGet(page),
			page.reload({ waitUntil: "domcontentloaded" }),
		])

		const article = page.locator("article", { hasText: E2E_FEED_POST.title }).first()
		await expect(article).toBeVisible()
		await Promise.all([
			page.waitForURL(new RegExp(`/posts/${E2E_POST_ID}$`)),
			article.getByRole("button", { name: "Discuss" }).click(),
		])

		await expect(page.getByTestId("post-page")).toBeVisible({ timeout: 20000 })
		await expect(page.getByRole("heading", { name: E2E_FEED_POST.title, level: 1 })).toBeVisible()
	})
})

// Мок-режим чата включён на уровне e2e-сборки
// (VITE_USE_CHAT_MOCK=true в preview-with-mock.cjs).
test.describe("PostPage — /posts/:id", () => {
	test("guest direct link loads full post and Live Chat without auth modal", async ({ page }) => {
		await mockPostByIdGet(page, E2E_POST_ID, fullPost)

		await page.goto(`/posts/${E2E_POST_ID}`)

		await expect(page.getByRole("heading", { name: "Live Chat" })).toBeVisible({ timeout: 30000 })

		await expect(page).toHaveURL(new RegExp(`/posts/${E2E_POST_ID}$`))
		await expect(page.getByTestId("auth-modal")).toHaveCount(0)
		await expect(page.getByTestId("post-page")).toBeVisible({ timeout: 20000 })
		await expect(page.getByRole("heading", { name: E2E_FEED_POST.title, level: 1 })).toBeVisible()
		await expect(page.getByText(fullPost.content)).toBeVisible()
		await expect(page.getByText(MOCK_POST_AUTHOR.username)).toBeVisible()
		await expect(page.getByRole("button", { name: "← Back" })).toBeVisible()
		await expect(page.getByRole("button", { name: "Post actions" })).toHaveCount(0)
		await expect(page.getByRole("heading", { name: "Live Chat" })).toBeVisible()
	})

	test("missing post shows 404 without Try again", async ({ page }) => {
		await mockPostByIdError(page, E2E_MISSING_POST_ID, 404, "Post not found")

		await Promise.all([
			waitForGetPostById(page, E2E_MISSING_POST_ID, { status: 404 }),
			page.goto(`/posts/${E2E_MISSING_POST_ID}`),
		])

		await expect(page).toHaveURL(new RegExp(`/posts/${E2E_MISSING_POST_ID}$`))
		await expect(page.getByText("Post not found").first()).toBeVisible()
		await expect(page.getByRole("heading", { name: "Internal Server Error" })).toHaveCount(0)
		await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0)
		await expect(page.getByRole("button", { name: "Go back" })).toBeVisible()
	})

	test("GET 500 shows ServerErrorState with Try again", async ({ page }) => {
		await mockPostByIdError(page, E2E_POST_ID, 500, "Server error")

		await Promise.all([
			waitForGetPostById(page, E2E_POST_ID, { status: 500 }),
			page.goto(`/posts/${E2E_POST_ID}`, { waitUntil: "domcontentloaded" }),
		])

		await expect(page).toHaveURL(new RegExp(`/posts/${E2E_POST_ID}$`))
		await expect(page.getByRole("heading", { name: "Internal Server Error" })).toBeVisible({
			timeout: 20000,
		})
		await expect(page.getByRole("button", { name: "Try again" })).toBeVisible()
	})

	test("navigating to missing id after valid post does not show stale content", async ({ page }) => {
		await mockPostByIdGet(page, E2E_POST_ID, fullPost)
		await mockPostByIdError(page, E2E_MISSING_POST_ID, 404, "Post not found")

		await page.goto(`/posts/${E2E_POST_ID}`)
		await expect(page.getByRole("heading", { name: E2E_FEED_POST.title, level: 1 })).toBeVisible()

		await page.goto(`/posts/${E2E_MISSING_POST_ID}`)
		await expect(page.getByText("Post not found").first()).toBeVisible({ timeout: 20000 })
		await expect(page.getByRole("heading", { name: E2E_FEED_POST.title, level: 1 })).toHaveCount(0)
	})

	test("guest and non-owner do not see Delete on another user's post page", async ({ page }) => {
		await mockPostByIdGet(page, E2E_POST_ID, fullPost)

		await page.goto(`/posts/${E2E_POST_ID}`)
		await expect(page.getByTestId("post-page")).toBeVisible({ timeout: 20000 })
		await expect(page.getByTestId("post-footer-edit-btn")).toHaveCount(0)
		await expect(page.getByRole("button", { name: "Post actions" })).toHaveCount(0)

		await setAuthToken(page)
		await mockCurrentUser(page, nonOwnerUser)
		await Promise.all([
			waitForUsersMeGet(page),
			waitForGetPostById(page, E2E_POST_ID),
			page.reload({ waitUntil: "domcontentloaded" }),
		])

		await expect(page.getByTestId("post-page")).toBeVisible({ timeout: 20000 })
		await expect(page.getByTestId("post-footer-edit-btn")).toHaveCount(0)
		await expect(page.getByRole("button", { name: "Post actions" })).toHaveCount(0)
	})

	test("post author sees footer Edit on post page", async ({ page }) => {
		await setAuthToken(page)
		await mockCurrentUser(page, MOCK_POST_AUTHOR)
		await mockPostByIdGet(page, E2E_POST_ID, fullPost)

		await page.goto(`/posts/${E2E_POST_ID}`)
		await expect(page.getByTestId("post-page")).toBeVisible({ timeout: 20000 })
		await expect(page.getByTestId("post-footer-edit-btn")).toBeVisible()
		await expect(page.getByTestId("post-likes-count")).toHaveText("0")
		await expect(page.getByTestId("post-like-btn")).toBeVisible()
		await expect(page.getByRole("button", { name: "Discuss" })).toHaveCount(0)
	})

	test("post author sees dropdown Edit and Delete on post page", async ({ page }) => {
		await setAuthToken(page)
		await mockCurrentUser(page, MOCK_POST_AUTHOR)
		await mockPostByIdGet(page, E2E_POST_ID, fullPost)

		await page.goto(`/posts/${E2E_POST_ID}`)
		const article = page.getByTestId("post-page").locator("article").first()
		await expect(article).toBeVisible({ timeout: 20000 })

		await article.getByRole("button", { name: "Post actions" }).click()
		const dropdown = article.locator("div.absolute.right-0")
		await expect(dropdown.getByRole("button", { name: "Edit" })).toBeVisible()
		await expect(dropdown.getByRole("button", { name: "Delete" })).toBeVisible()
	})

	test("authorized user can like post on post page", async ({ page }) => {
		const likeState = { likedIds: new Set<string>(), likesCount: 0 }

		await setAuthToken(page)
		await mockCurrentUser(page, MOCK_POST_AUTHOR)
		await mockPostByIdGet(page, E2E_POST_ID, fullPost)
		await mockPostLikeMutations(page, likeState)

		await Promise.all([
			waitForUsersMeGet(page),
			waitForGetPostById(page, E2E_POST_ID),
			page.goto(`/posts/${E2E_POST_ID}`),
		])
		const article = page.getByTestId("post-page").locator("article").first()
		await expect(article).toBeVisible()

		const likeBtn = article.getByTestId("post-like-btn")
		await likeBtn.click()
		await expect(likeBtn).toHaveClass(/text-red-600/, { timeout: 20000 })
		await expect(article.getByTestId("post-likes-count")).toHaveText("1")
	})

	test("admin on another user's post page has Delete in menu but no footer Edit", async ({ page }) => {
		const othersPost = buildFullPost({
			author_id: "00000000-0000-0000-0000-000000000099",
			author_username: "other-author",
		})

		await setAuthToken(page)
		await mockCurrentUser(page, adminUser)
		await mockPostByIdGet(page, E2E_POST_ID, othersPost)

		await page.goto(`/posts/${E2E_POST_ID}`)
		await expect(page.getByTestId("post-page")).toBeVisible({ timeout: 20000 })
		await expect(page.getByTestId("post-footer-edit-btn")).toHaveCount(0)
		await expect(page.getByRole("button", { name: "Post actions" })).toBeVisible()
	})

	test("admin deletes another user's post and redirects to home", async ({ page }) => {
		const othersPost = buildFullPost({
			author_id: "00000000-0000-0000-0000-000000000099",
			author_username: "other-author",
		})

		await setAuthToken(page)
		await mockCurrentUser(page, adminUser)
		await mockPostByIdGetAndDelete(page, E2E_POST_ID, othersPost)

		await page.goto(`/posts/${E2E_POST_ID}`)
		await expect(page.getByRole("heading", { name: E2E_FEED_POST.title, level: 1 })).toBeVisible({
			timeout: 20000,
		})
		await expect(page.getByRole("button", { name: "Post actions" })).toBeVisible()

		await page.getByRole("button", { name: "Post actions" }).click()
		await page.getByRole("button", { name: "Delete", exact: true }).click()

		const dialog = page.getByRole("dialog", { name: "Delete post confirmation" })
		await expect(dialog).toBeVisible()

		await Promise.all([page.waitForURL("/"), dialog.getByRole("button", { name: "Delete", exact: true }).click()])

		await expect(page.getByTestId("post-page")).toHaveCount(0)
	})
})
