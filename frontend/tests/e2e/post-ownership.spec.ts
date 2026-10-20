import { test, expect, type Page } from "@playwright/test"
import { adminUser, feedPageBody, routeFeedPostsList, waitForUsersMeGet, setAuthToken } from "./helpers/posts-list"
import { waitForGetPostById } from "./helpers/post-page"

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
	title: "Post by user B",
	preview: "Preview content for B",
	published_at: "2026-04-22T16:34:06.388242Z",
	author_username: userB.username,
	author_id: userB.id,
	author_avatar: "https://placehold.co/40x40",
	comments_count: 2,
	image_urls: [],
}

const postByUserBFull = {
	...postByUserB,
	content: "Preview content for B",
	is_published: true,
	updated_at: postByUserB.published_at,
}

async function mockProfilePosts(
	page: Page,
	posts: Array<Record<string, unknown>>,
	drafts: Array<Record<string, unknown>> = [],
) {
	await page.route("**/users/me/posts**", async (route) => {
		if (route.request().method() === "GET") {
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify({ items: posts, total: posts.length }),
			})
			return
		}
		await route.continue()
	})

	await page.route("**/users/me/drafts**", async (route) => {
		if (route.request().method() === "GET") {
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify({ items: drafts, total: drafts.length }),
			})
			return
		}
		await route.continue()
	})
}

async function mockPosts(page: Page, posts: Array<Record<string, unknown>>) {
	await routeFeedPostsList(page, async (route) => {
		const url = new URL(route.request().url())
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: feedPageBody(posts, url),
		})
	})

	await page.route("**/posts/*", async (route) => {
		const request = route.request()
		const url = new URL(request.url())
		const match = /^\/posts\/(.+)$/.exec(url.pathname)
		if (request.method() === "GET" && match) {
			const post = posts.find((item) => (item as { id: string }).id === match[1])
			if (post) {
				await route.fulfill({
					status: 200,
					contentType: "application/json",
					body: JSON.stringify(post),
				})
				return
			}
			await route.fulfill({
				status: 404,
				contentType: "application/json",
				body: JSON.stringify({ detail: "Not found" }),
			})
			return
		}
		await route.continue()
	})
}

async function mockCurrentUser(page: Page, user: Record<string, unknown>) {
	await page.route("**/users/me", async (route) => {
		const url = new URL(route.request().url())
		if (!url.pathname.endsWith("/users/me")) {
			await route.continue()
			return
		}
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify(user),
		})
	})
}

function profileButton(page: Page) {
	return page.locator('[data-testid="header-profile-btn"]:visible, [data-testid="header-profile-btn-mobile"]:visible')
}

async function openProfileDropdown(page: Page) {
	const toggle = profileButton(page)
	await expect(toggle).toHaveCount(1, { timeout: 20000 })
	await toggle.click({ timeout: 20000 })
	const profileItem = page.getByTestId("header-dropdown-profile-btn")
	await expect(profileItem).toBeVisible({ timeout: 20000 })
}

async function clickProfileDropdownItem(page: Page) {
	await openProfileDropdown(page)
	const menuItem = page.getByTestId("header-dropdown-profile-btn")
	await expect(menuItem).toBeVisible({ timeout: 20000 })
	await Promise.all([
		page.waitForURL(/\/profile$/, { timeout: 20000 }),
		menuItem.click({ timeout: 20000 }),
	])
}

test("Guest feed does not show edit action in post footer", async ({ page }) => {
	await mockPosts(page, [postByUserB])
	await mockProfilePosts(page, [postByUserB])

	await page.goto("/")
	const article = page.locator("article", { hasText: postByUserB.title }).first()
	await expect(article).toBeVisible({ timeout: 20000 })
	await expect(article.locator('.flex.gap-5 button[type="button"]')).toHaveCount(1)
	await expect(article.getByRole("button", { name: "Edit" })).toHaveCount(0)
})

test(
	"Logged in non-owner post does not show Edit/Delete buttons in feed and direct edit is denied",
	async ({ page }) => {
		await setAuthToken(page)
		await mockCurrentUser(page, userA)
		await mockPosts(page, [postByUserB])
		await mockProfilePosts(page, [postByUserB])

		await page.goto("/")
		const article = page.locator("article", { hasText: postByUserB.title }).first()
		await expect(article).toBeVisible({ timeout: 20000 })
		await expect(article.getByRole("button", { name: "Edit" })).toHaveCount(0)
		await expect(article.getByRole("button", { name: "Delete" })).toHaveCount(0)

		await page.goto(`/edit-post/${postByUserB.id}`, { timeout: 60000, waitUntil: "domcontentloaded" })
		await page.waitForURL(`**/edit-post/${postByUserB.id}`, { timeout: 60000 })
		await expect(page.getByText("You are not allowed to edit this post.")).toBeVisible({ timeout: 60000 })
		await expect(page.getByRole("button", { name: "Back" })).toBeVisible({ timeout: 60000 })
	})

test("Admin direct /edit-post/:id for another user's post is denied", async ({ page }) => {
	await setAuthToken(page)
	await mockCurrentUser(page, adminUser)
	await mockPosts(page, [postByUserB])

	await page.goto(`/edit-post/${postByUserB.id}`, { timeout: 60000, waitUntil: "domcontentloaded" })
	await page.waitForURL(`**/edit-post/${postByUserB.id}`, { timeout: 60000 })
	await expect(page.getByText("You are not allowed to edit this post.")).toBeVisible({ timeout: 60000 })
	await expect(page.getByRole("button", { name: "Back" })).toBeVisible({ timeout: 60000 })
	await expect(page.getByPlaceholder("Enter post title")).toHaveCount(0)
})

test("Header dropdown Profile item navigates to /profile", async ({ page }) => {
	await setAuthToken(page)
	await mockCurrentUser(page, userB)
	await mockPosts(page, [postByUserB])
	await mockProfilePosts(page, [postByUserB])

	await page.goto("/")
	await expect(page.locator("article", { hasText: postByUserB.title }).first()).toBeVisible({ timeout: 20000 })
	await expect(profileButton(page)).toHaveCount(1, { timeout: 20000 })
	await clickProfileDropdownItem(page)
})

test("Header dropdown has no duplicate My posts item", async ({ page }) => {
	await setAuthToken(page)
	await mockCurrentUser(page, userB)
	await mockPosts(page, [postByUserB])
	await mockProfilePosts(page, [postByUserB])

	await page.goto("/")
	await expect(page.locator("article", { hasText: postByUserB.title }).first()).toBeVisible({ timeout: 20000 })
	await openProfileDropdown(page)
	await expect(page.getByTestId("header-dropdown-my-posts-btn")).toHaveCount(0)
})

test("Direct /profile loads My posts without prior visit to home feed", async ({ page }) => {
	await setAuthToken(page)
	await mockCurrentUser(page, userB)
	await mockProfilePosts(page, [postByUserB])

	await page.goto("/profile")
	await expect(page).toHaveURL(/\/profile$/, { timeout: 20000 })
	await page.getByRole("button", { name: "My posts" }).click()

	const article = page.locator("article", { hasText: postByUserB.title }).first()
	await expect(article).toBeVisible({ timeout: 20000 })
	await expect(article.getByRole("button", { name: "Edit" })).toBeVisible({ timeout: 20000 })
	await expect(article.getByRole("button", { name: "Delete" })).toBeVisible({ timeout: 20000 })
})

test("Reload on /profile keeps My posts loaded", async ({ page }) => {
	await setAuthToken(page)
	await mockCurrentUser(page, userB)
	await mockProfilePosts(page, [postByUserB])

	await page.goto("/profile")
	await expect(page).toHaveURL(/\/profile$/, { timeout: 20000 })
	await page.reload()
	await expect(page).toHaveURL(/\/profile$/, { timeout: 20000 })
	await page.getByRole("button", { name: "My posts" }).click()
	await expect(page.locator("article", { hasText: postByUserB.title }).first()).toBeVisible({ timeout: 20000 })
})

test("Owner can open edit form and save their own post", async ({ page }) => {
	await setAuthToken(page)
	await mockCurrentUser(page, userB)

	let posts = [postByUserB]
	let profilePosts = [postByUserB]
	await routeFeedPostsList(page, async (route) => {
		const url = new URL(route.request().url())
		await route.fulfill({ status: 200, contentType: "application/json", body: feedPageBody(posts, url) })
	})

	await page.route("**/users/me/posts**", async (route) => {
		if (route.request().method() === "GET") {
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify({ items: profilePosts, total: profilePosts.length }),
			})
			return
		}
		await route.continue()
	})

	const editedTitle = "Post by user B (edited)"

	await page.route(`**/posts/${postByUserB.id}`, async (route) => {
		const request = route.request()
		if (request.method() === "PUT") {
			posts = [{ ...postByUserB, title: editedTitle }]
			profilePosts = posts
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify({
					...postByUserBFull,
					title: editedTitle,
				}),
			})
			return
		}
		if (request.method() === "GET") {
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify(postByUserBFull),
			})
			return
		}
		await route.continue()
	})

	await Promise.all([
		waitForUsersMeGet(page),
		waitForGetPostById(page, postByUserB.id),
		page.goto(`/edit-post/${postByUserB.id}`),
	])

	await expect(page.getByPlaceholder("Enter post title")).toBeVisible()
	await page.getByPlaceholder("Enter post title").fill("Post by user B (edited)")
	const cm = page.locator(".CodeMirror").first()
	await cm.waitFor({ timeout: 15000 })
	await cm.click()
	await page.keyboard.type(
		"Edited preview content with enough length to pass validation and save the post successfully.",
	)

	const [response] = await Promise.all([
		page.waitForResponse(
			(res) => res.url().includes(`/posts/${postByUserB.id}`) && res.request().method() === "PUT",
		),
		page.getByRole("button", { name: "Post Now" }).first().click(),
	])

	expect(response.ok()).toBeTruthy()
	const resJson = await response.json()
	expect(resJson.title).toBe(editedTitle)

	await expect(page).toHaveURL(/\/profile$/, { timeout: 20000 })
	await page.getByRole("button", { name: "My posts" }).click()

	const article = page.locator("article", { hasText: "Post by user B (edited)" }).first()
	await expect(article).toBeVisible({ timeout: 20000 })
	await expect(article.getByRole("heading", { name: "Post by user B (edited)" })).toBeVisible({ timeout: 20000 })
})

test("Shows error and keeps user on edit page when save returns 403", async ({ page }) => {
	await setAuthToken(page)
	await mockCurrentUser(page, userB)

	await routeFeedPostsList(page, async (route) => {
		const url = new URL(route.request().url())
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: feedPageBody([postByUserB], url),
		})
	})

	await page.route(`**/posts/${postByUserB.id}`, async (route) => {
		const request = route.request()
		if (request.method() === "PUT") {
			await route.fulfill({
				status: 403,
				contentType: "application/json",
				body: JSON.stringify({ detail: "You are not allowed to edit this post." }),
			})
			return
		}
		if (request.method() === "GET") {
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify(postByUserBFull),
			})
			return
		}
		await route.continue()
	})

	await Promise.all([
		waitForGetPostById(page, postByUserB.id),
		page.goto(`/edit-post/${postByUserB.id}`, { waitUntil: "domcontentloaded" }),
	])
	await expect(page.getByPlaceholder("Enter post title")).toBeVisible()

	await page.getByPlaceholder("Enter post title").fill("Post by user B (forbidden update)")
	const cm = page.locator(".CodeMirror").first()
	await cm.waitFor({ timeout: 15000 })
	await cm.click()
	await page.keyboard.type(
		"Attempt to save should fail with forbidden response and keep form visible to the user.",
	)

	const [response] = await Promise.all([
		page.waitForResponse(
			(res) => res.url().includes(`/posts/${postByUserB.id}`) && res.request().method() === "PUT",
		),
		page.getByRole("button", { name: "Post Now" }).first().click(),
	])

	expect(response.status()).toBe(403)
	await expect(page).toHaveURL(new RegExp(`/edit-post/${postByUserB.id}$`))
	// Используем .first() чтобы избежать strict mode violation (может быть два элемента с этим текстом)
	await expect(page.getByText("You are not allowed to edit this post.").first()).toBeVisible({ timeout: 20000 })
	await expect(page.getByPlaceholder("Enter post title")).toBeVisible({ timeout: 20000 })
})

test("Defensive edge case: shows error in delete modal when delete returns 403", async ({ page }) => {
	await setAuthToken(page)
	await mockCurrentUser(page, userB)
	await mockPosts(page, [postByUserB])
	await mockProfilePosts(page, [postByUserB])

	await page.route(`**/posts/${postByUserB.id}`, async (route) => {
		const request = route.request()
		if (request.method() === "GET") {
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify(postByUserB),
			})
			return
		}
		if (request.method() === "DELETE") {
			await route.fulfill({
				status: 403,
				contentType: "application/json",
				body: JSON.stringify({ detail: "You are not allowed to delete this post." }),
			})
			return
		}
		await route.continue()
	})

	await page.goto("/profile")
	await expect(page).toHaveURL(/\/profile$/, { timeout: 20000 })
	await page.getByRole("button", { name: "My posts" }).click()

	const article = page.locator("article", { hasText: postByUserB.title }).first()
	await expect(article).toBeVisible({ timeout: 20000 })

	const deleteButton = article.getByRole("button", { name: "Delete" }).first()
	await expect(deleteButton).toBeVisible({ timeout: 20000 })
	await deleteButton.click()

	const [response] = await Promise.all([
		page.waitForResponse(
			(res) => res.url().includes(`/posts/${postByUserB.id}`) && res.request().method() === "DELETE",
		),
		page.locator('div[role="dialog"], .fixed.inset-0').getByRole("button", { name: "Delete" }).first().click(),
	])

	expect(response.status()).toBe(403)
	await expect(page.getByText("You are not allowed to delete this post.")).toBeVisible({ timeout: 20000 })
	await expect(article).toBeVisible({ timeout: 20000 })
})