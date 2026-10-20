// tests/e2e/posts-list-filters.spec.ts

import { test, expect } from "@playwright/test"
import {
	fillPostsSearch,
	gotoFeed,
	mockPostsApi,
	selectPostsSortField,
	setPostsPublishedFrom,
	setPostsPublishedTo,
	togglePostsPopular,
	waitForFeedPostsGetMatching,
} from "./helpers/posts-list"

const userA = {
	id: "00000000-0000-0000-0000-0000000000a1",
	email: "user-a@example.com",
	username: "user-a",
	role: "user",
}

const quietPost = {
	id: "post-quiet",
	title: "Quiet feed post",
	preview: "No engagement yet",
	published_at: "2026-04-10T10:00:00.000Z",
	author_username: userA.username,
	author_id: userA.id,
	author_avatar: "https://placehold.co/40x40",
	comments_count: 0,
	likes_count: 0,
	saves_count: 0,
	image_urls: [],
}

const popularPost = {
	id: "post-popular",
	title: "Popular feed post",
	preview: "Trending content",
	published_at: "2026-04-22T16:00:00.000Z",
	author_username: userA.username,
	author_id: userA.id,
	author_avatar: "https://placehold.co/40x40",
	comments_count: 0,
	likes_count: 12,
	saves_count: 0,
	image_urls: [],
}

const midPost = {
	id: "post-mid",
	title: "Mid-month feed post",
	preview: "Between date bounds",
	published_at: "2026-04-20T12:00:00.000Z",
	author_username: userA.username,
	author_id: userA.id,
	author_avatar: "https://placehold.co/40x40",
	comments_count: 3,
	likes_count: 1,
	saves_count: 0,
	image_urls: [],
}

const filterPosts = [quietPost, midPost, popularPost]

test.describe("PostsList — server filters (feed)", () => {
	test.beforeEach(async ({ page }) => {
		await mockPostsApi(page, filterPosts)
		await gotoFeed(page)
		await expect(page.locator("article")).toHaveCount(3)
	})

	test("Popular sends popular=true and hides posts without engagement", async ({ page }) => {
		const responsePromise = waitForFeedPostsGetMatching(
			page,
			(url) => url.searchParams.get("popular") === "true",
		)
		await togglePostsPopular(page)
		const response = await responsePromise

		expect(response.ok()).toBeTruthy()
		await expect(page.locator("article", { hasText: popularPost.title })).toHaveCount(1)
		await expect(page.locator("article", { hasText: midPost.title })).toHaveCount(1)
		await expect(page.locator("article", { hasText: quietPost.title })).toHaveCount(0)
	})

	test("search sends search query and filters posts by title", async ({ page }) => {
		const [response] = await Promise.all([
			waitForFeedPostsGetMatching(page, (url) => url.searchParams.get("search") === "Popular"),
			fillPostsSearch(page, "Popular"),
		])

		expect(response.ok()).toBeTruthy()
		await expect(page.locator("article", { hasText: popularPost.title })).toHaveCount(1)
		await expect(page.locator("article", { hasText: midPost.title })).toHaveCount(0)
		await expect(page.locator("article", { hasText: quietPost.title })).toHaveCount(0)
	})

	test("search with no matches shows empty search state", async ({ page }) => {
		const [response] = await Promise.all([
			waitForFeedPostsGetMatching(page, (url) => url.searchParams.get("search") === "zzznomatch"),
			fillPostsSearch(page, "zzznomatch"),
		])

		expect(response.ok()).toBeTruthy()
		await expect(page.getByRole("heading", { name: "Nothing found for your search" })).toBeVisible()
		await expect(page.locator("article")).toHaveCount(0)
	})

	test("sort by Likes sends sort=likes and orders posts by likes desc", async ({ page }) => {
		const [response] = await Promise.all([
			waitForFeedPostsGetMatching(page, (url) => url.searchParams.get("sort") === "likes"),
			selectPostsSortField(page, "Likes"),
		])

		expect(response.ok()).toBeTruthy()

		await expect(page.locator("article").nth(0)).toContainText(popularPost.title)
		await expect(page.locator("article").nth(1)).toContainText(midPost.title)
		await expect(page.locator("article").nth(2)).toContainText(quietPost.title)
	})

	test("date range sends published_from/to and filters posts — проверка URL", async ({ page }) => {
		// Выбираем дату 2026-04-19
		await setPostsPublishedFrom(page, "2026-04-19")
		await setPostsPublishedTo(page, "2026-04-21")
		// Применяем фильтр (нажатие Enter или ожидание обновления)
		await page.keyboard.press("Enter")

		// Ждём, когда URL обновится с правильными параметрами
		await expect(async () => {
			const url = new URL(page.url())
			expect(url.searchParams.get("published_from")).toBe("2026-04-19")
			expect(url.searchParams.get("published_to")).toBe("2026-04-21")
		}).toPass({ timeout: 5000 })

		// Проверяем результат фильтрации
		await expect(page.locator("article")).toHaveCount(1, { timeout: 10000 })
		await expect(page.locator("article", { hasText: midPost.title })).toHaveCount(1)
		await expect(page.locator("article", { hasText: quietPost.title })).toHaveCount(0)
		await expect(page.locator("article", { hasText: popularPost.title })).toHaveCount(0)
	})

	test("Popular with no matches shows empty search state", async ({ page }) => {
		await mockPostsApi(page, [quietPost])
		await gotoFeed(page)

		await togglePostsPopular(page)

		await expect(page.getByRole("heading", { name: "Nothing found for your search" })).toBeVisible()
		await expect(page.locator("article")).toHaveCount(0)
	})
})