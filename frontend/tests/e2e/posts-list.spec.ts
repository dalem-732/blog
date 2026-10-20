import { test, expect } from "@playwright/test"
import {
	fillPostsSearch,
	mockCurrentUser,
	mockMutableProfilePostsApi,
	mockPostsApi,
	mockProfilePostsApi,
	setAuthToken,
	gotoFeed,
	gotoProfile,
} from "./helpers/posts-list"

const userA = {
	id: "00000000-0000-0000-0000-0000000000a1",
	email: "user-a@example.com",
	username: "user-a",
	role: "user",
}

const userB = {
	id: "00000000-0000-0000-0000-0000000000b2",
	email: "user-b@example.com",
	username: "user-b",
	role: "user",
}

const postByUserA = {
	id: "post-a",
	title: "Alpha post by user A",
	preview: "Alpha preview text",
	published_at: "2026-04-20T10:00:00.000Z",
	author_username: userA.username,
	author_id: userA.id,
	author_avatar: "https://placehold.co/40x40",
	comments_count: 1,
	image_urls: [],
}

const postByUserB = {
	id: "post-b",
	title: "Beta post by user B",
	preview: "Beta preview text",
	published_at: "2026-04-22T16:34:06.388242Z",
	author_username: userB.username,
	author_id: userB.id,
	author_avatar: "https://placehold.co/40x40",
	comments_count: 3,
	image_urls: [],
}

const postWithCover = {
	...postByUserB,
	image_urls: ["https://placehold.co/800x400"],
}

test.describe("PostsList — feed (Post)", () => {
	test("empty feed shows default empty state", async ({ page }) => {
		await mockPostsApi(page, [])
		await gotoFeed(page)

		await expect(page.getByRole("heading", { name: "No posts yet" })).toBeVisible()
		await expect(page.getByRole("button", { name: "Create your first posts" })).toBeVisible()
	})

	test("feed post shows Discuss and hides Edit for guest", async ({ page }) => {
		await mockPostsApi(page, [postByUserB])
		await gotoFeed(page)

		const article = page.locator("article", { hasText: postByUserB.title }).first()
		await expect(article).toBeVisible()
		await expect(article.getByRole("button", { name: "Discuss" })).toBeVisible()
		await expect(article.getByRole("button", { name: "Edit" })).toHaveCount(0)
	})

	test("feed post with image_urls shows cover image", async ({ page }) => {
		await mockPostsApi(page, [postWithCover])
		await gotoFeed(page)

		const article = page.locator("article", { hasText: postWithCover.title }).first()
		await expect(article).toBeVisible()

		const cover = article.getByRole("img", { name: postWithCover.title })
		await expect(cover).toBeVisible()
		await expect(cover).toHaveAttribute("src", postWithCover.image_urls[0])
	})

	test("search with no match shows empty search state", async ({ page }) => {
		await mockPostsApi(page, [postByUserA, postByUserB])
		await gotoFeed(page)
		await expect(page.locator("article").first()).toBeVisible()

		await fillPostsSearch(page, "no-such-post-query")

		await expect(page.getByRole("heading", { name: "Nothing found for your search" })).toBeVisible()
		await expect(page.getByText("Try a different keyword or clear the search field.")).toBeVisible()
		await expect(page.locator("article")).toHaveCount(0)
	})

	test("search filters feed posts by title", async ({ page }) => {
		await mockPostsApi(page, [postByUserA, postByUserB])
		await gotoFeed(page)
		await expect(page.locator("article")).toHaveCount(2)

		await fillPostsSearch(page, "Alpha")

		await expect(page.locator("article", { hasText: postByUserA.title })).toHaveCount(1)
		await expect(page.locator("article", { hasText: postByUserB.title })).toHaveCount(0)
	})
})

test.describe("PostsList — profile (Post inProfile)", () => {
	test.beforeEach(async ({ page }) => {
		await setAuthToken(page)
		await mockCurrentUser(page, userB)
	})

	test("My posts shows only owner posts with Edit and without Discuss", async ({ page }) => {
		await mockProfilePostsApi(page, { posts: [postByUserB] })
		await gotoProfile(page)
		await expect(page.getByRole("button", { name: "My posts" })).toBeVisible()

		const ownArticle = page.locator("article", { hasText: postByUserB.title }).first()
		await expect(ownArticle).toBeVisible()
		await expect(page.locator("article", { hasText: postByUserA.title })).toHaveCount(0)
		await expect(ownArticle.getByRole("button", { name: "Edit" })).toBeVisible()
		await expect(ownArticle.getByRole("button", { name: "Delete" })).toBeVisible()
		await expect(ownArticle.getByRole("button", { name: "Discuss" })).toHaveCount(0)
	})

	test("My posts shows cover image when post has image_urls", async ({ page }) => {
		await mockProfilePostsApi(page, { posts: [postWithCover] })
		await gotoProfile(page)
		await expect(page.getByRole("button", { name: "My posts" })).toBeVisible()

		const ownArticle = page.locator("article", { hasText: postWithCover.title }).first()
		await expect(ownArticle).toBeVisible()
		const cover = ownArticle.getByRole("img", { name: postWithCover.title })
		await expect(cover).toBeVisible()
		await expect(cover).toHaveAttribute("src", postWithCover.image_urls[0])
	})

	test("My posts shows published date next to edit action", async ({ page }) => {
		await mockProfilePostsApi(page, { posts: [postByUserB] })
		await gotoProfile(page)
		await expect(page.getByRole("button", { name: "My posts" })).toBeVisible()

		const ownArticle = page.locator("article", { hasText: postByUserB.title }).first()
		await expect(ownArticle).toBeVisible()
		await expect(ownArticle.getByTestId("post-published-date")).toHaveText("April 22")
	})

	test("My posts empty when user has no own posts in feed", async ({ page }) => {
		await mockProfilePostsApi(page, { posts: [] })
		await gotoProfile(page)

		await expect(page.getByRole("heading", { name: "No posts yet" })).toBeVisible()
		await expect(
			page.getByText("Start sharing your thoughts and ideas. Create your first post to get started."),
		).toBeVisible()
		await expect(page.getByRole("button", { name: "Create your first posts" })).toBeVisible()
		await expect(page.locator("article")).toHaveCount(0)
	})

	test("Drafts tab shows drafts empty state", async ({ page }) => {
		await mockProfilePostsApi(page, { posts: [postByUserB], drafts: [] })
		await page.goto("/profile")
		await page.getByRole("button", { name: "Drafts" }).click()

		await expect(page.getByRole("heading", { name: "No drafts yet" })).toBeVisible({ timeout: 20000 })
		await expect(
			page.getByText("Start writing your thoughts and ideas. Your drafts will appear here."),
		).toBeVisible()
		await expect(page.getByRole("button", { name: "Create your first posts" })).toBeVisible()
		await expect(page.locator("article")).toHaveCount(0)
	})

	test("profile search with no match shows empty search state", async ({ page }) => {
		await mockProfilePostsApi(page, { posts: [postByUserB] })
		await page.goto("/profile")
		await expect(page.locator("article", { hasText: postByUserB.title })).toBeVisible({ timeout: 20000 })

		await fillPostsSearch(page, "missing-keyword")

		await expect(page.getByRole("heading", { name: "Nothing found for your search" })).toBeVisible()
		await expect(page.locator("article")).toHaveCount(0)
	})
})

test.describe("ProfilePosts — pagination", () => {
	const PROFILE_POSTS_PER_PAGE = 10

	const makeProfilePosts = (count: number) =>
		Array.from({ length: count }, (_, index) => ({
			id: `profile-post-${index + 1}`,
			title: `Profile post ${index + 1}`,
			preview: `Preview text ${index + 1}`,
			published_at: `2026-04-${String(index + 1).padStart(2, "0")}T10:00:00.000Z`,
			author_username: userB.username,
			author_id: userB.id,
			author_avatar: "https://placehold.co/40x40",
			comments_count: 0,
			image_urls: [],
		}))

	test.beforeEach(async ({ page }) => {
		await setAuthToken(page)
		await mockCurrentUser(page, userB)
	})

	test("page 2 requests skip=10 and shows next slice", async ({ page }) => {
		const allPosts = makeProfilePosts(15)
		await mockProfilePostsApi(page, { posts: allPosts, postsTotal: 15 })

		await page.goto("/profile")
		await expect(page.locator("article")).toHaveCount(PROFILE_POSTS_PER_PAGE, { timeout: 20000 })
		await expect(page.getByRole("heading", { name: "Profile post 15", exact: true })).toBeVisible()
		await expect(page.getByRole("heading", { name: "Profile post 5", exact: true })).toHaveCount(0)
		await expect(page.getByRole("button", { name: "2" })).toBeVisible()

		const [response] = await Promise.all([
			page.waitForResponse(
				(res) =>
					res.request().method() === "GET"
          && res.url().includes("/users/me/posts")
          && new URL(res.url()).searchParams.get("skip") === "10",
			),
			page.getByRole("button", { name: "2" }).click(),
		])

		expect(response.ok()).toBeTruthy()
		await expect(page.locator("article")).toHaveCount(5, { timeout: 20000 })
		await expect(page.getByRole("heading", { name: "Profile post 5", exact: true })).toBeVisible()
		await expect(page.getByRole("heading", { name: "Profile post 15", exact: true })).toHaveCount(0)
	})

	test("delete on page 1 refills list from page 2 without reload", async ({ page }) => {
		const allPosts = makeProfilePosts(15)
		const postToDelete = allPosts[14]
		await mockMutableProfilePostsApi(page, allPosts)

		await page.goto("/profile")
		await expect(page.locator("article")).toHaveCount(PROFILE_POSTS_PER_PAGE, { timeout: 20000 })
		await expect(page.getByRole("heading", { name: "Profile post 15", exact: true })).toBeVisible()
		await expect(page.getByRole("heading", { name: "Profile post 5", exact: true })).toHaveCount(0)

		const card = page.locator("article", { hasText: postToDelete.title as string }).first()
		await card.getByRole("button", { name: "Delete" }).click()

		const modal = page.getByRole("dialog", { name: "Delete post confirmation" })
		await expect(modal).toBeVisible()

		const refillResponse = page.waitForResponse(
			(res) =>
				res.request().method() === "GET"
				&& res.url().includes("/users/me/posts")
				&& new URL(res.url()).searchParams.get("skip") === "0",
		)

		const [deleteResponse] = await Promise.all([
			page.waitForResponse(
				(res) =>
					res.url().includes(`/posts/${postToDelete.id}`)
					&& res.request().method() === "DELETE",
			),
			modal.getByRole("button", { name: "Delete" }).click(),
		])

		expect(deleteResponse.ok()).toBeTruthy()
		const refill = await refillResponse
		expect(refill.ok()).toBeTruthy()

		await expect(modal).toHaveCount(0, { timeout: 10000 })
		await expect(page.getByRole("heading", { name: "Profile post 15", exact: true })).toHaveCount(0)
		await expect(page.locator("article")).toHaveCount(PROFILE_POSTS_PER_PAGE, { timeout: 20000 })
		await expect(page.getByRole("heading", { name: "Profile post 5", exact: true })).toBeVisible()
		await expect(page).toHaveURL(/\/profile$/)
	})
})

test.describe("PostsFeed — pagination", () => {
	const FEED_POSTS_PER_PAGE = 20

	const makeFeedPosts = (count: number) =>
		Array.from({ length: count }, (_, index) => ({
			id: `feed-post-${index + 1}`,
			title: `Feed post ${index + 1}`,
			preview: `Preview text ${index + 1}`,
			published_at: `2026-04-${String(index + 1).padStart(2, "0")}T10:00:00.000Z`,
			author_username: userA.username,
			author_id: userA.id,
			author_avatar: "https://placehold.co/40x40",
			comments_count: 0,
			image_urls: [],
		}))

	test("page 2 requests skip=20 and shows next slice", async ({ page }) => {
		const allPosts = makeFeedPosts(25)
		await mockPostsApi(page, allPosts, { postsTotal: 25 })

		await page.goto("/")
		await expect(page.locator("article")).toHaveCount(FEED_POSTS_PER_PAGE, { timeout: 20000 })
		await expect(page.getByRole("heading", { name: "Feed post 25", exact: true })).toBeVisible()
		await expect(page.getByRole("heading", { name: "Feed post 5", exact: true })).toHaveCount(0)
		await expect(page.getByRole("button", { name: "2" })).toBeVisible()

		const [response] = await Promise.all([
			page.waitForResponse(
				(res) =>
					res.request().method() === "GET"
          && res.url().includes("/posts")
          && new URL(res.url()).searchParams.get("skip") === "20",
			),
			page.getByRole("button", { name: "2" }).click(),
		])

		expect(response.ok()).toBeTruthy()
		await expect(page.locator("article")).toHaveCount(5, { timeout: 20000 })
		await expect(page.getByRole("heading", { name: "Feed post 5", exact: true })).toBeVisible()
		await expect(page.getByRole("heading", { name: "Feed post 25", exact: true })).toHaveCount(0)
	})
})
