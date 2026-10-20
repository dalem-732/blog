import { test, expect, type Locator, type Page } from "@playwright/test"
import {
	adminUser,
	mockCurrentUser,
	mockPostsApi,
	mockProfilePostsApi,
	setAuthToken,
	waitForFeedPostsGet,
	waitForUsersMeGet,
	waitForSavedPostsGet,
	getSavedPostsRoutePattern,
	gotoFeed,
	feedPageBody,
} from "./helpers/posts-list"
import {
	buildFullPost,
	E2E_POST_ID,
	mockPostByIdGet,
	MOCK_POST_AUTHOR,
	waitForGetPostById,
} from "./helpers/post-page"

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
	likes_count: 0,
	is_liked: false,
	is_saved: false,
}

function articleForPost(page: Page, title: string) {
	return page.locator("article", { hasText: title }).first()
}

function postActionsButton(article: Locator) {
	return article.getByRole("button", { name: "Post actions" })
}

function postDropdownPanel(article: Locator) {
	return article.locator("div.absolute.right-0")
}

function waitForDeletePost(page: Page, postId: string) {
	return page.waitForResponse((res) => {
		if (res.request().method() !== "DELETE") {
			return false
		}
		const { pathname } = new URL(res.url())
		return pathname.endsWith(`/posts/${postId}`)
	})
}

async function mockSavedPostsList(page: Page) {
	await page.route(getSavedPostsRoutePattern(), async (route) => {
		if (route.request().method() !== "GET") {
			await route.continue()
			return
		}

		const url = new URL(route.request().url())
		const savedPosts = [{ ...postByUserB, is_saved: true }]

		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: feedPageBody(savedPosts, url),
		})
	})
}

test.describe("Post feed dropdown — owner", () => {
	test("menu opens; click outside closes; Edit navigates to editor", async ({ page }) => {
		await setAuthToken(page)
		await mockCurrentUser(page, userB)
		await mockPostsApi(page, [postByUserB])

		await gotoFeed(page)
		const article = articleForPost(page, postByUserB.title)
		await expect(article).toBeVisible({ timeout: 20000 })

		const menuButton = postActionsButton(article)
		await expect(menuButton).toBeVisible()
		await menuButton.click()

		const dropdown = postDropdownPanel(article)
		await expect(dropdown.getByRole("button", { name: "Edit" })).toBeVisible()
		await expect(dropdown.getByRole("button", { name: "Delete" })).toBeVisible()

		await page.locator("body").click({ position: { x: 8, y: 8 } })
		await expect(dropdown).toHaveCount(0)

		await menuButton.click()
		await Promise.all([
			page.waitForURL(new RegExp(`/edit-post/${postByUserB.id}$`)),
			dropdown.getByRole("button", { name: "Edit" }).click(),
		])
	})

	test("Delete from menu removes post from feed", async ({ page }) => {
		await setAuthToken(page)
		await mockCurrentUser(page, userB)
		await mockPostsApi(page, [postByUserB])

		await page.route(`**/posts/${postByUserB.id}`, async (route) => {
			if (route.request().method() === "DELETE") {
				await route.fulfill({ status: 204, body: "" })
				return
			}

			await route.continue()
		})

		await gotoFeed(page)
		const article = articleForPost(page, postByUserB.title)
		await expect(article).toBeVisible({ timeout: 20000 })

		await postActionsButton(article).click()
		await postDropdownPanel(article).getByRole("button", { name: "Delete" }).click()

		const dialog = page.getByRole("dialog", { name: "Delete post confirmation" })
		await expect(dialog).toBeVisible()
		await Promise.all([
			waitForDeletePost(page, postByUserB.id),
			dialog.getByRole("button", { name: "Delete", exact: true }).click(),
		])

		await expect(page.locator("article", { hasText: postByUserB.title })).toHaveCount(0)
	})
})

test.describe("Post feed dropdown — admin", () => {
	test("admin sees Delete only (no Edit) on another user's post", async ({ page }) => {
		await setAuthToken(page)
		await mockCurrentUser(page, adminUser)
		await mockPostsApi(page, [postByUserB])

		await gotoFeed(page)
		const article = articleForPost(page, postByUserB.title)
		await expect(article).toBeVisible({ timeout: 20000 })

		const menuButton = postActionsButton(article)
		await expect(menuButton).toBeVisible()
		await menuButton.click()

		const dropdown = postDropdownPanel(article)
		await expect(dropdown.getByRole("button", { name: "Delete" })).toBeVisible()
		await expect(dropdown.getByRole("button", { name: "Edit" })).toHaveCount(0)
	})

	test("admin can delete another user's post from feed", async ({ page }) => {
		await setAuthToken(page)
		await mockCurrentUser(page, adminUser)
		await mockPostsApi(page, [postByUserB])

		await page.route(`**/posts/${postByUserB.id}`, async (route) => {
			if (route.request().method() === "DELETE") {
				await route.fulfill({ status: 204, body: "" })
				return
			}

			await route.continue()
		})

		await gotoFeed(page)
		const article = articleForPost(page, postByUserB.title)
		await expect(article).toBeVisible({ timeout: 20000 })

		await postActionsButton(article).click()
		await postDropdownPanel(article).getByRole("button", { name: "Delete" }).click()

		const dialog = page.getByRole("dialog", { name: "Delete post confirmation" })
		await expect(dialog).toBeVisible()
		await dialog.getByRole("button", { name: "Delete" }).click()

		await expect(article).toHaveCount(0, { timeout: 20000 })
	})
})

test.describe("Post feed dropdown — access control", () => {
	test("guest and non-owner do not see post actions menu", async ({ page }) => {
		await mockPostsApi(page, [postByUserB])
		await gotoFeed(page)

		const article = articleForPost(page, postByUserB.title)
		await expect(article).toBeVisible()
		await expect(postActionsButton(article)).toHaveCount(0)

		await setAuthToken(page)
		await mockCurrentUser(page, userA)
		await Promise.all([
			waitForFeedPostsGet(page),
			page.reload(),
		])

		await expect(articleForPost(page, postByUserB.title)).toBeVisible()
		await expect(postActionsButton(articleForPost(page, postByUserB.title))).toHaveCount(0)
	})
})

test.describe("Post saved dropdown — access control", () => {
	test("guest and non-owner do not see post actions menu on saved page", async ({ page }) => {
		await mockSavedPostsList(page)
		await page.goto("/saved")

		await expect(page.getByTestId("auth-modal")).toBeVisible({ timeout: 20000 })
		await expect(page.locator("article")).toHaveCount(0)

		await setAuthToken(page)
		await mockCurrentUser(page, userA)
		await page.reload()

		const article = articleForPost(page, postByUserB.title)
		await expect(article).toBeVisible({ timeout: 20000 })
		await expect(postActionsButton(article)).toHaveCount(0)
	})
})

test.describe("Post dropdown — regression", () => {
	test("profile my posts keeps footer Edit/Delete without header menu", async ({ page }) => {
		await setAuthToken(page)
		await mockCurrentUser(page, userB)
		await mockProfilePostsApi(page, { posts: [postByUserB] })

		await page.goto("/profile")
		await page.getByRole("button", { name: "My posts" }).click()

		const article = articleForPost(page, postByUserB.title)
		await expect(article).toBeVisible({ timeout: 20000 })
		await expect(postActionsButton(article)).toHaveCount(0)
		await expect(article.getByRole("button", { name: "Edit" }).first()).toBeVisible()
		await expect(article.getByRole("button", { name: "Delete" }).first()).toBeVisible()
	})

	test("saved page shows post actions menu for owner own post", async ({ page }) => {
		await setAuthToken(page)
		await mockCurrentUser(page, userB)
		await mockSavedPostsList(page)

		await Promise.all([
			waitForUsersMeGet(page),
			waitForSavedPostsGet(page),
			page.goto("/saved"),
		])

		const article = articleForPost(page, postByUserB.title)
		await expect(article).toBeVisible()

		await postActionsButton(article).click()
		const dropdown = postDropdownPanel(article)
		await expect(dropdown.getByRole("button", { name: "Edit" })).toBeVisible()
		await expect(dropdown.getByRole("button", { name: "Delete" })).toBeVisible()
	})
})

test.describe("Post feed dropdown — mobile viewport", () => {
	test.use({ viewport: { width: 390, height: 844 } })

	test("owner sees post actions menu in feed on mobile", async ({ page }) => {
		await setAuthToken(page)
		await mockCurrentUser(page, userB)
		await mockPostsApi(page, [postByUserB])

		await gotoFeed(page)
		const article = articleForPost(page, postByUserB.title)
		await expect(article).toBeVisible({ timeout: 20000 })

		const menuButton = postActionsButton(article)
		await expect(menuButton).toBeVisible()
		await menuButton.click()

		const dropdown = postDropdownPanel(article)
		await expect(dropdown.getByRole("button", { name: "Edit" })).toBeVisible()
		await expect(dropdown.getByRole("button", { name: "Delete" })).toBeVisible()
	})

	test("admin sees Delete in saved list on mobile", async ({ page }) => {
		await setAuthToken(page)
		await mockCurrentUser(page, adminUser)
		await mockSavedPostsList(page)

		await page.goto("/saved")
		const article = articleForPost(page, postByUserB.title)
		await expect(article).toBeVisible({ timeout: 20000 })

		await postActionsButton(article).click()
		const dropdown = postDropdownPanel(article)
		await expect(dropdown.getByRole("button", { name: "Delete" })).toBeVisible()
		await expect(dropdown.getByRole("button", { name: "Edit" })).toHaveCount(0)
	})
})

test.describe("Post page dropdown", () => {
	function postPageArticle(page: Page) {
		return page.getByTestId("post-page").locator("article").first()
	}

	test("owner sees Edit and Delete in dropdown on post page", async ({ page }) => {
		await setAuthToken(page)
		await mockCurrentUser(page, MOCK_POST_AUTHOR)
		await mockPostByIdGet(page, E2E_POST_ID, buildFullPost())

		await Promise.all([
			waitForGetPostById(page, E2E_POST_ID),
			page.goto(`/posts/${E2E_POST_ID}`),
		])
		await expect(postPageArticle(page)).toBeVisible({ timeout: 30000 })

		const menuButton = postActionsButton(postPageArticle(page))
		await expect(menuButton).toBeVisible()
		await menuButton.click()

		const dropdown = postDropdownPanel(postPageArticle(page))
		await expect(dropdown.getByRole("button", { name: "Edit" })).toBeVisible()
		await expect(dropdown.getByRole("button", { name: "Delete" })).toBeVisible()
	})

	test("admin sees Delete only on another user's post page", async ({ page }) => {
		const othersPost = buildFullPost({
			author_id: "00000000-0000-0000-0000-000000000099",
			author_username: "other-author",
		})

		await setAuthToken(page)
		await mockCurrentUser(page, adminUser)
		await mockPostByIdGet(page, E2E_POST_ID, othersPost)

		await page.goto(`/posts/${E2E_POST_ID}`)
		await expect(postPageArticle(page)).toBeVisible({ timeout: 20000 })
		await expect(page.getByTestId("post-footer-edit-btn")).toHaveCount(0)

		await postActionsButton(postPageArticle(page)).click()
		const dropdown = postDropdownPanel(postPageArticle(page))
		await expect(dropdown.getByRole("button", { name: "Delete" })).toBeVisible()
		await expect(dropdown.getByRole("button", { name: "Edit" })).toHaveCount(0)
	})

	test("guest does not see post actions menu on post page", async ({ page }) => {
		await mockPostByIdGet(page, E2E_POST_ID, buildFullPost())

		await page.goto(`/posts/${E2E_POST_ID}`)
		await expect(postPageArticle(page)).toBeVisible({ timeout: 20000 })
		await expect(postActionsButton(postPageArticle(page))).toHaveCount(0)
		await expect(page.getByTestId("post-like-btn")).toBeVisible()
	})
})

test.describe("Post feed dropdown — admin on saved page", () => {
	test("admin sees Delete only (no Edit) on another user's post in saved list", async ({ page }) => {
		await setAuthToken(page)
		await mockCurrentUser(page, adminUser)
		await mockSavedPostsList(page)

		await page.goto("/saved")
		const article = articleForPost(page, postByUserB.title)
		await expect(article).toBeVisible({ timeout: 20000 })

		await postActionsButton(article).click()
		const dropdown = postDropdownPanel(article)
		await expect(dropdown.getByRole("button", { name: "Delete" })).toBeVisible()
		await expect(dropdown.getByRole("button", { name: "Edit" })).toHaveCount(0)
	})
})