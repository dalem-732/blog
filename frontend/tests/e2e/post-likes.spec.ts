import { test, expect, type Locator, type Page } from "@playwright/test"
import { MOCK_AUTH_USER } from "./helpers/auth-modal"
import { feedPageBody, routeFeedPostsList, waitForSavedPostsGet, gotoFeed, setAuthToken } from "./helpers/posts-list"

const feedPost = {
	id: "00000000-0000-0000-0000-0000000000f1",
	title: "Post likes e2e feed item",
	preview: "Preview for likes flow",
	published_at: "2026-04-22T16:34:06.388242Z",
	author_username: "author-b",
	author_id: "00000000-0000-0000-0000-0000000000b2",
	author_avatar: "https://placehold.co/40x40",
	comments_count: 1,
	image_urls: [] as string[],
	likes_count: 0,
	is_liked: false,
	is_saved: false,
}

type LikesMockState = {
	likedIds: Set<string>
	savedIds: Set<string>
	likesCount: number
}

function postWithLikes(post: typeof feedPost, state: LikesMockState) {
	return {
		...post,
		is_liked: state.likedIds.has(post.id),
		likes_count: state.likesCount,
		is_saved: state.savedIds.has(post.id),
	}
}

async function mockCurrentUser(page: Page) {
	await page.route("**/users/me", async (route) => {
		const url = new URL(route.request().url())
		if (!url.pathname.endsWith("/users/me") || route.request().method() !== "GET") {
			await route.continue()
			return
		}
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify(MOCK_AUTH_USER),
		})
	})
}

async function mockLikesApi(page: Page, state: LikesMockState) {
	await routeFeedPostsList(page, async (route) => {
		const url = new URL(route.request().url())
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: feedPageBody([postWithLikes(feedPost, state)], url),
		})
	})

	await page.route(/\/posts(\/|$)/, async (route) => {
		const request = route.request()
		const url = new URL(request.url())
		const { pathname } = url

		if (pathname.endsWith("/posts/saved") && request.method() === "GET") {
			const savedPosts = [...state.savedIds]
				.filter((id) => id === feedPost.id)
				.map(() => postWithLikes(feedPost, state))
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: feedPageBody(savedPosts, url),
			})
			return
		}

		const likeMutation = /\/posts\/([^/]+)\/like$/.exec(pathname)
		if (likeMutation && request.method() === "POST") {
			state.likedIds.add(likeMutation[1])
			state.likesCount += 1
			await route.fulfill({
				status: 201,
				contentType: "application/json",
				body: JSON.stringify({
					post_id: likeMutation[1],
					user_id: MOCK_AUTH_USER.id,
					created_at: "2026-06-13T12:00:00Z",
				}),
			})
			return
		}

		if (likeMutation && request.method() === "DELETE") {
			state.likedIds.delete(likeMutation[1])
			state.likesCount = Math.max(0, state.likesCount - 1)
			await route.fulfill({ status: 204, body: "" })
			return
		}

		await route.continue()
	})
}

function articleForPost(page: Page) {
	return page.locator("article", { hasText: feedPost.title }).first()
}

function likeButton(article: Locator) {
	return article.getByTestId("post-like-btn")
}

function likesCount(article: Locator) {
	return article.getByTestId("post-likes-count")
}

function waitForPostLike(page: Page, postId: string, method: "POST" | "DELETE") {
	return page.waitForResponse((res) => {
		if (res.request().method() !== method) {
			return false
		}
		const { pathname } = new URL(res.url())
		return pathname.endsWith(`/posts/${postId}/like`)
	})
}

test.describe("Post likes — guest", () => {
	test("клик по like открывает модалку, счётчик не меняется", async ({ page }) => {
		const state: LikesMockState = { likedIds: new Set(), savedIds: new Set(), likesCount: 0 }
		await mockLikesApi(page, state)

		await gotoFeed(page)
		const article = articleForPost(page)
		await expect(article).toBeVisible({ timeout: 20000 })

		await likeButton(article).click()
		await expect(page.getByTestId("auth-modal")).toBeVisible({ timeout: 20000 })
		await expect(likesCount(article)).toHaveText("0")
		await expect(page).toHaveURL(/\/$/)
	})
})

test.describe("Post likes — authorized", () => {
	test.beforeEach(async ({ page }) => {
		await setAuthToken(page)
		await mockCurrentUser(page)
	})

	test("like на ленте → активная иконка и счётчик +1; unlike откатывает", async ({ page }) => {
		const state: LikesMockState = { likedIds: new Set(), savedIds: new Set(), likesCount: 0 }
		await mockLikesApi(page, state)

		await gotoFeed(page)
		const article = articleForPost(page)
		await expect(article).toBeVisible({ timeout: 20000 })

		const likeBtn = likeButton(article)
		await expect(likeBtn).not.toHaveClass(/text-red-600/)
		await expect(likesCount(article)).toHaveText("0")

		await likeBtn.click()
		await expect(likeBtn).toHaveClass(/text-red-600/, { timeout: 20000 })
		await expect(likesCount(article)).toHaveText("1")

		await likeBtn.click()
		await expect(likeBtn).not.toHaveClass(/text-red-600/, { timeout: 20000 })
		await expect(likesCount(article)).toHaveText("0")
	})

	test("like на ленте → тот же пост на /saved с тем же состоянием", async ({ page }) => {
		const state: LikesMockState = {
			likedIds: new Set(),
			savedIds: new Set([feedPost.id]),
			likesCount: 0,
		}
		await mockLikesApi(page, state)

		await gotoFeed(page)
		const feedArticle = articleForPost(page)
		await expect(feedArticle).toBeVisible()

		await Promise.all([
			waitForPostLike(page, feedPost.id, "POST"),
			likeButton(feedArticle).click(),
		])
		await expect(likesCount(feedArticle)).toHaveText("1")

		await Promise.all([
			waitForSavedPostsGet(page),
			page.goto("/saved"),
		])
		const savedArticle = page.locator("article", { hasText: feedPost.title }).first()
		await expect(savedArticle).toBeVisible()
		await expect(likeButton(savedArticle)).toHaveClass(/text-red-600/)
		await expect(likesCount(savedArticle)).toHaveText("1")
	})
})

test.describe("Post likes — mobile viewport", () => {
	test.use({ viewport: { width: 390, height: 844 } })

	test("счётчик лайков виден в футере карточки на мобильной ширине", async ({ page }) => {
		const state: LikesMockState = { likedIds: new Set(), savedIds: new Set(), likesCount: 3 }
		await setAuthToken(page)
		await mockCurrentUser(page)
		await mockLikesApi(page, state)

		await gotoFeed(page)
		const article = articleForPost(page)
		await expect(article).toBeVisible({ timeout: 20000 })
		await expect(likesCount(article)).toHaveText("3")
		await expect(likeButton(article)).toBeVisible()
	})
})