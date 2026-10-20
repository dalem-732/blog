import { test, expect, type Locator, type Page } from "@playwright/test"
import { MOCK_AUTH_USER } from "./helpers/auth-modal"
import { feedPageBody, routeFeedPostsList, gotoFeed, gotoSaved, setAuthToken } from "./helpers/posts-list"

const feedPost = {
	id: "00000000-0000-0000-0000-0000000000f1",
	title: "Saved posts e2e feed item",
	preview: "Preview for saved posts flow",
	published_at: "2026-04-22T16:34:06.388242Z",
	author_username: "author-b",
	author_id: "00000000-0000-0000-0000-0000000000b2",
	author_avatar: "https://placehold.co/40x40",
	comments_count: 1,
	image_urls: [],
}

type SavedMockState = {
	savedIds: Set<string>
	savedListStatus: number
	savedListCalls: number
}

function postWithSavedFlag(post: typeof feedPost, savedIds: Set<string>) {
	return { ...post, is_saved: savedIds.has(post.id) }
}


async function mockCurrentUser(page: Page) {
	await page.route("**/users/me", async (route) => {
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify(MOCK_AUTH_USER),
		})
	})
}

async function mockSavedPostsApi(page: Page, state: SavedMockState) {
	await routeFeedPostsList(page, async (route) => {
		const url = new URL(route.request().url())
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: feedPageBody([postWithSavedFlag(feedPost, state.savedIds)], url),
		})
	})

	await page.route(/\/posts(\/|$)/, async (route) => {
		const request = route.request()
		const url = new URL(request.url())
		const { pathname } = url

		if (pathname.endsWith("/posts/saved") && request.method() === "GET") {
			state.savedListCalls += 1
			if (state.savedListStatus !== 200) {
				await route.fulfill({
					status: state.savedListStatus,
					contentType: "application/json",
					body: JSON.stringify({ detail: "Server error" }),
				})
				return
			}

			const savedPosts = [...state.savedIds].map((id) =>
				id === feedPost.id ? postWithSavedFlag(feedPost, state.savedIds) : null,
			).filter(Boolean)

			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: feedPageBody(savedPosts as Array<Record<string, unknown>>, url),
			})
			return
		}

		const savedMutation = /\/posts\/([^/]+)\/saved$/.exec(pathname)
		if (savedMutation && request.method() === "POST") {
			state.savedIds.add(savedMutation[1])
			await route.fulfill({
				status: 201,
				contentType: "application/json",
				body: JSON.stringify({
					post_id: savedMutation[1],
					user_id: MOCK_AUTH_USER.id,
					created_at: "2026-06-13T12:00:00Z",
				}),
			})
			return
		}

		if (savedMutation && request.method() === "DELETE") {
			state.savedIds.delete(savedMutation[1])
			await route.fulfill({ status: 204, body: "" })
			return
		}

		await route.continue()
	})
}

function articleForPost(page: Page) {
	return page.locator("article", { hasText: feedPost.title }).first()
}

function saveButton(article: Locator) {
	return article.getByTestId("post-save-btn")
}

test.describe("Saved posts — guest", () => {
	test("клик по save открывает модалку, URL ленты не меняется", async ({ page }) => {
		const state: SavedMockState = { savedIds: new Set(), savedListStatus: 200, savedListCalls: 0 }
		await mockSavedPostsApi(page, state)

		await gotoFeed(page)
		await expect(articleForPost(page)).toBeVisible()

		await saveButton(articleForPost(page)).click()
		await expect(page.getByTestId("auth-modal")).toBeVisible({ timeout: 20000 })
		await expect(page).toHaveURL(/\/$/)
	})
})

test.describe("Saved posts — authorized", () => {
	test.beforeEach(async ({ page }) => {
		await setAuthToken(page)
		await mockCurrentUser(page)
	})

	test("save на ленте → залитая иконка → пост на /saved", async ({ page }) => {
		const state: SavedMockState = { savedIds: new Set(), savedListStatus: 200, savedListCalls: 0 }
		await mockSavedPostsApi(page, state)

		await gotoFeed(page)
		const article = articleForPost(page)
		await expect(article).toBeVisible()

		const saveBtn = saveButton(article)
		await expect(saveBtn).not.toHaveClass(/text-brand/)
		await saveBtn.click()
		await expect(saveBtn).toHaveClass(/text-brand/, { timeout: 20000 })

		await gotoSaved(page)
		await expect(page).toHaveURL(/\/saved$/)
		await expect(page.locator("article", { hasText: feedPost.title }).first()).toBeVisible()
	})

	test("unsave на /saved → empty state", async ({ page }) => {
		const state: SavedMockState = {
			savedIds: new Set([feedPost.id]),
			savedListStatus: 200,
			savedListCalls: 0,
		}
		await mockSavedPostsApi(page, state)

		await page.goto("/saved")
		const article = page.locator("article", { hasText: feedPost.title }).first()
		await expect(article).toBeVisible({ timeout: 20000 })

		await saveButton(article).click()
		await expect(page.getByText("No saved posts yet").first()).toBeVisible({ timeout: 20000 })
	})

	test("unsave на ленте → /saved показывает empty state", async ({ page }) => {
		const state: SavedMockState = {
			savedIds: new Set([feedPost.id]),
			savedListStatus: 200,
			savedListCalls: 0,
		}
		await mockSavedPostsApi(page, state)

		await gotoFeed(page)
		const article = articleForPost(page)
		await expect(article).toBeVisible()

		const saveBtn = saveButton(article)
		await expect(saveBtn).toHaveClass(/text-brand/)
		await saveBtn.click()
		await expect(saveBtn).not.toHaveClass(/text-brand/, { timeout: 20000 })

		await page.goto("/saved")
		await expect(page.getByText("No saved posts yet").first()).toBeVisible({ timeout: 20000 })
	})
})

test.describe("Saved posts — errors", () => {
	test.beforeEach(async ({ page }) => {
		await setAuthToken(page)
		await mockCurrentUser(page)
	})

	test("ошибка GET /posts/saved → Try again перезагружает список", async ({ page }) => {
		const state: SavedMockState = { savedIds: new Set(), savedListStatus: 500, savedListCalls: 0 }
		await mockSavedPostsApi(page, state)

		await page.goto("/saved")
		await expect(page.getByRole("button", { name: "Try again" })).toBeVisible({ timeout: 20000 })
		expect(state.savedListCalls).toBeGreaterThanOrEqual(1)

		state.savedListStatus = 200
		await page.getByRole("button", { name: "Try again" }).click()

		await expect(page.getByText("No saved posts yet").first()).toBeVisible({ timeout: 20000 })
		expect(state.savedListCalls).toBeGreaterThanOrEqual(2)
	})
})