import { test, expect } from "@playwright/test"
import {
	mockPostsApi,
	gotoFeed,
	fillPostsSearch,
	togglePostsPopular,
	selectPostsSortField,
	waitForFeedPostsGetMatching,
} from "./helpers/posts-list"

const userA = {
	id: "user-a",
	username: "alpha",
}

const posts = [
	{
		id: "post-1",
		title: "Alpha post",
		preview: "First post",
		published_at: "2026-04-10T10:00:00.000Z",
		author_username: userA.username,
		author_avatar: "",
		comments_count: 0,
		likes_count: 5,
		saves_count: 0,
		image_urls: [],
	},
	{
		id: "post-2",
		title: "Beta post",
		preview: "Second post",
		published_at: "2026-04-12T10:00:00.000Z",
		author_username: userA.username,
		author_avatar: "",
		comments_count: 2,
		likes_count: 0,
		saves_count: 0,
		image_urls: [],
	},
	{
		id: "post-3",
		title: "Gamma post",
		preview: "Third post",
		published_at: "2026-04-14T10:00:00.000Z",
		author_username: userA.username,
		author_avatar: "",
		comments_count: 0,
		likes_count: 0,
		saves_count: 0,
		image_urls: [],
	},
]

test.describe("Feed smoke tests", () => {
	test.beforeEach(async ({ page }) => {
		await mockPostsApi(page, posts)
	})

	test("Feed displays posts and shows Discuss button", async ({ page }) => {
		await gotoFeed(page)
		await expect(page.locator("article")).toHaveCount(3)
		await expect(page.locator("article", { hasText: "Alpha post" }).first()).toBeVisible()
		await expect(
			page.locator("article", { hasText: "Alpha post" }).first().getByRole("button", { name: "Discuss" }),
		).toBeVisible()
	})

	test("Popular filter shows only posts with engagement", async ({ page }) => {
		await gotoFeed(page)
		await togglePostsPopular(page)
		await expect(page.locator("article")).toHaveCount(2)
		await expect(page.locator("article", { hasText: "Alpha post" })).toBeVisible()
		await expect(page.locator("article", { hasText: "Beta post" })).toBeVisible()
		await expect(page.locator("article", { hasText: "Gamma post" })).toHaveCount(0)
	})

	test("Search filters by title", async ({ page }) => {
		await gotoFeed(page)
		await fillPostsSearch(page, "Beta")
		await expect(page.locator("article")).toHaveCount(1)
		await expect(page.locator("article", { hasText: "Beta post" })).toBeVisible()
		await expect(page.locator("article", { hasText: "Alpha post" })).toHaveCount(0)
	})

	test("Sort by Likes orders posts correctly", async ({ page }) => {
		await gotoFeed(page)

		// Меняем сортировку и ждём ответа с параметром sort=likes
		const [response] = await Promise.all([
			waitForFeedPostsGetMatching(page, (url) => url.searchParams.get("sort") === "likes"),
			selectPostsSortField(page, "Likes"),
		])
		expect(response.ok()).toBeTruthy()

		// После обновления читаем заголовки
		const firstTitle = await page.locator("article").nth(0).locator("h2").textContent()
		expect(firstTitle).toContain("Alpha post")
		const secondTitle = await page.locator("article").nth(1).locator("h2").textContent()
		expect(secondTitle).toContain("Gamma post")
		const thirdTitle = await page.locator("article").nth(2).locator("h2").textContent()
		expect(thirdTitle).toContain("Beta post")
	})

	test("Pagination shows page 2 when enough posts", async ({ page }) => {
		// Создаём 25 постов
		const manyPosts = Array.from({ length: 25 }, (_, i) => ({
			id: `post-${i}`,
			title: `Post ${i}`,
			preview: `Preview ${i}`,
			published_at: new Date(2026, 3, 1 + i).toISOString(),
			author_username: "user",
			author_avatar: "",
			comments_count: 0,
			likes_count: 0,
			saves_count: 0,
			image_urls: [],
		}))
		await mockPostsApi(page, manyPosts, { postsTotal: 25 })

		await gotoFeed(page)
		await expect(page.locator("article")).toHaveCount(20)
		await expect(page.getByRole("button", { name: "2" })).toBeVisible()

		const [response] = await Promise.all([
			waitForFeedPostsGetMatching(page, (url) => url.searchParams.get("skip") === "20"),
			page.getByRole("button", { name: "2" }).click(),
		])
		expect(response.ok()).toBeTruthy()
		await expect(page.locator("article")).toHaveCount(5)
	})
})