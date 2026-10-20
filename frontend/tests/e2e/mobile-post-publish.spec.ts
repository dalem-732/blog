import { test, expect, type Page } from "@playwright/test"
import { MOCK_AUTH_USER } from "./helpers/auth-modal"
import { feedPageBody, routeFeedPostsList, setAuthToken } from "./helpers/posts-list"

const MOBILE_VIEWPORT = { width: 390, height: 844 }

const CONTENT_50_CHARS
	= "Mobile post publish e2e content with enough length for validation."

const existingPost = {
	id: "00000000-0000-0000-0000-0000000000e1",
	title: "Mobile edit e2e original",
	preview: "Original preview for mobile edit e2e test case.",
	published_at: "2026-04-22T16:34:06.388242Z",
	author_username: MOCK_AUTH_USER.username,
	author_id: MOCK_AUTH_USER.id,
	author_avatar: "https://placehold.co/40x40",
	comments_count: 0,
	image_urls: [] as string[],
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

async function fillPostForm(page: Page, title: string, content: string) {
	await expect(page.getByPlaceholder("Enter post title")).toBeVisible({ timeout: 20000 })
	await page.getByPlaceholder("Enter post title").fill(title)
	const editor = page.locator(".CodeMirror").first()
	await editor.waitFor({ timeout: 15000 })
	await editor.click()
	await page.keyboard.type(content)
}

test.describe("Mobile post publish", () => {
	test.use({ viewport: MOBILE_VIEWPORT })

	test.beforeEach(async ({ page }) => {
		await setAuthToken(page)
		await mockCurrentUser(page)
	})

	test("create on /posts/new via Post Now submits and redirects to /", async ({ page }) => {
		const newTitle = "Mobile create e2e post"
		const createdPost = {
			id: "00000000-0000-0000-0000-0000000000c1",
			title: newTitle,
			preview: CONTENT_50_CHARS.slice(0, 80),
			published_at: "2026-06-13T12:00:00.000Z",
			author_username: MOCK_AUTH_USER.username,
			author_id: MOCK_AUTH_USER.id,
			author_avatar: "",
			comments_count: 0,
			image_urls: [] as string[],
		}

		let feedPosts: typeof createdPost[] = []

		await routeFeedPostsList(page, async (route) => {
			const url = new URL(route.request().url())
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: feedPageBody(feedPosts, url),
			})
		})

		await page.route("**/posts", async (route) => {
			const request = route.request()
			const url = new URL(request.url())

			if (request.method() === "POST" && url.pathname.endsWith("/posts")) {
				feedPosts = [createdPost]
				await route.fulfill({
					status: 201,
					contentType: "application/json",
					body: JSON.stringify(createdPost),
				})
				return
			}

			await route.continue()
		})

		await page.goto("/posts/new", { waitUntil: "networkidle", timeout: 30000 })
		await expect(page).toHaveURL(/\/posts\/new$/)
		await expect(page.getByRole("button", { name: /←?\s*Back/ }).first()).toBeVisible()

		// Проверяем, что кнопка Post Now изначально заблокирована
		const postNow = page.getByRole("button", { name: "Post Now" })
		await expect(postNow).toBeDisabled()

		await fillPostForm(page, newTitle, CONTENT_50_CHARS)

		await expect(postNow).toBeEnabled()
		await expect(postNow).toBeVisible()

		// На мобильной версии кнопка Save Draft должна присутствовать
		const saveDraftButton = page.getByRole("button", { name: "Save Draft" })
		await expect(saveDraftButton).toBeVisible()

		const previewButton = page.getByRole("button", { name: "Preview" })
		await expect(previewButton).toBeVisible()

		const postNowBox = await postNow.boundingBox()
		const saveDraftBox = await saveDraftButton.boundingBox()
		const previewBox = await previewButton.boundingBox()
		expect(postNowBox).toBeTruthy()
		expect(saveDraftBox).toBeTruthy()
		expect(previewBox).toBeTruthy()
		if (!postNowBox || !saveDraftBox || !previewBox) return

		expect(postNowBox.y).toBeLessThan(saveDraftBox.y)
		expect(Math.abs(saveDraftBox.y - previewBox.y)).toBeLessThan(4)
		expect(saveDraftBox.x).toBeLessThan(previewBox.x)
		expect(postNowBox.width).toBeGreaterThan(saveDraftBox.width)

		const [response] = await Promise.all([
			page.waitForResponse((res) => res.url().includes("/posts") && res.request().method() === "POST"),
			postNow.click(),
		])

		expect(response.ok()).toBeTruthy()
		await expect(page).toHaveURL("/", { timeout: 30000 })
	})

	test("edit on /edit-post/:id via Save in header saves and redirects to /profile", async ({ page }) => {
		const editedTitle = "Mobile edit e2e updated"
		const postFull = {
			...existingPost,
			content: CONTENT_50_CHARS,
			is_published: true,
			updated_at: existingPost.published_at,
		}

		let posts = [existingPost]

		await routeFeedPostsList(page, async (route) => {
			const url = new URL(route.request().url())
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: feedPageBody(posts, url),
			})
		})

		await page.route(`**/posts/${existingPost.id}`, async (route) => {
			const request = route.request()

			if (request.method() === "PUT") {
				posts = [{ ...existingPost, title: editedTitle }]
				await route.fulfill({
					status: 200,
					contentType: "application/json",
					body: JSON.stringify({ ...postFull, title: editedTitle }),
				})
				return
			}

			if (request.method() === "GET") {
				await route.fulfill({
					status: 200,
					contentType: "application/json",
					body: JSON.stringify(postFull),
				})
				return
			}

			await route.continue()
		})

		await page.goto(`/edit-post/${existingPost.id}`, { waitUntil: "networkidle" })
		await expect(page.getByRole("button", { name: /←?\s*Back/ }).first()).toBeVisible()
		await fillPostForm(page, editedTitle, CONTENT_50_CHARS)

		const saveBtn = page.getByRole("button", { name: "Save", exact: true })
		await expect(saveBtn).toBeEnabled()

		const [response] = await Promise.all([
			page.waitForResponse(
				(res) => res.url().includes(`/posts/${existingPost.id}`) && res.request().method() === "PUT",
			),
			saveBtn.click(),
		])

		expect(response.ok()).toBeTruthy()
		await expect(page).toHaveURL(/\/profile$/, { timeout: 30000 })
	})
})