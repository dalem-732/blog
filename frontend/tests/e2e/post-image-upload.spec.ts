import { test, expect, type Page } from "@playwright/test"
import { fillPostForm, MOCK_AUTH_USER, setupAuthenticatedPostEditor } from "./helpers/post-form"
import { feedPageBody, routeFeedPostsList } from "./helpers/posts-list"

const CONTENT_50_CHARS
	= "Image upload e2e content with enough length to pass content validation."

const pngBuffer = (padding = 32) =>
	Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(padding)])

async function setFile(page: Page, name: string, mimeType: string, buffer: Buffer) {
	await page.locator('input[type="file"]').setInputFiles({ name, mimeType, buffer })
}

test.describe("Post image upload", () => {
	test.beforeEach(async ({ page }) => {
		await setupAuthenticatedPostEditor(page)
	})

	test("Create: valid PNG shows form preview and is sent in image_urls", async ({ page }) => {
		let captured: string[] = []
		const createdPost = {
			id: "00000000-0000-0000-0000-0000000000a1",
			title: "Image create title",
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
				captured = (request.postDataJSON()?.image_urls ?? []) as string[]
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

		await page.goto("/posts/new")
		await fillPostForm(page, "Image create title", CONTENT_50_CHARS)
		await setFile(page, "valid.png", "image/png", pngBuffer())

		const previews = page.getByTestId("post-image-previews")
		await expect(previews.locator("img")).toHaveCount(1)
		await expect(page.getByTestId("post-image-error")).toHaveCount(0)

		const postNow = page.getByRole("button", { name: "Post Now" })
		await Promise.all([
			page.waitForResponse((res) => res.url().includes("/posts") && res.request().method() === "POST"),
			postNow.click(),
		])

		expect(captured).toHaveLength(1)
		expect(captured[0]).toMatch(/^data:image\/png/)
		await expect(page).toHaveURL(/\/$/, { timeout: 20000 })
	})

	test("Invalid type is rejected with an error and not added", async ({ page }) => {
		await page.goto("/posts/new")
		await fillPostForm(page, "Bad type title", CONTENT_50_CHARS)
		await setFile(page, "animation.gif", "image/gif", pngBuffer())

		await expect(page.getByTestId("post-image-error")).toBeVisible()
		await expect(page.getByTestId("post-image-previews")).toHaveCount(0)
	})

	test("Oversized file is rejected with an error", async ({ page }) => {
		await page.goto("/posts/new")
		await fillPostForm(page, "Oversize title", CONTENT_50_CHARS)
		await setFile(page, "huge.png", "image/png", pngBuffer(600 * 1024))

		await expect(page.getByTestId("post-image-error")).toBeVisible()
		await expect(page.getByTestId("post-image-previews")).toHaveCount(0)
	})

	test("Re-selecting the same file appends a second preview", async ({ page }) => {
		await page.goto("/posts/new")
		await fillPostForm(page, "Reselect title", CONTENT_50_CHARS)

		await setFile(page, "same.png", "image/png", pngBuffer())
		await expect(page.getByTestId("post-image-previews").locator("img")).toHaveCount(1)

		await setFile(page, "same.png", "image/png", pngBuffer())
		await expect(page.getByTestId("post-image-previews").locator("img")).toHaveCount(2)
	})

	test("Upload via file input works", async ({ page }) => {
		await page.goto("/posts/new")
		await fillPostForm(page, "Drop title", CONTENT_50_CHARS)

		// Загружаем файл через input
		await setFile(page, "drop.png", "image/png", pngBuffer())

		await expect(page.getByTestId("post-image-previews").locator("img")).toHaveCount(1)
		await expect(page.getByTestId("post-image-error")).toHaveCount(0)
	})

	test("Edit: existing image_urls are shown as previews on load", async ({ page }) => {
		const postId = "00000000-0000-0000-0000-0000000000a2"
		const savedImage = `data:image/png;base64,${pngBuffer().toString("base64")}`
		const mockPost = {
			id: postId,
			title: "Edit image title",
			content: CONTENT_50_CHARS,
			preview: CONTENT_50_CHARS.slice(0, 40),
			author_id: MOCK_AUTH_USER.id,
			author_username: MOCK_AUTH_USER.username,
			author_avatar: "",
			published_at: "2026-01-01T00:00:00.000Z",
			comments_count: 0,
			image_urls: [savedImage],
			is_published: true,
			updated_at: "2026-01-01T00:00:00.000Z",
		}

		await page.route(`**/posts/${postId}`, async (route) => {
			if (route.request().method() !== "GET") {
				await route.continue()
				return
			}
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify(mockPost),
			})
		})

		await page.goto(`/edit-post/${postId}`)
		await expect(page.getByPlaceholder("Enter post title")).toHaveValue(mockPost.title, { timeout: 20000 })
		await expect(page.getByTestId("post-image-previews").locator("img")).toHaveCount(1)
	})

	test("Edit: remove existing image and save sends empty image_urls", async ({ page }) => {
		const postId = "00000000-0000-0000-0000-0000000000a3"
		const savedImage = `data:image/png;base64,${pngBuffer().toString("base64")}`
		const mockPost = {
			id: postId,
			title: "Edit remove image title",
			content: CONTENT_50_CHARS,
			preview: CONTENT_50_CHARS.slice(0, 40),
			author_id: MOCK_AUTH_USER.id,
			author_username: MOCK_AUTH_USER.username,
			author_avatar: "",
			published_at: "2026-01-01T00:00:00.000Z",
			comments_count: 0,
			image_urls: [savedImage],
			is_published: true,
			updated_at: "2026-01-01T00:00:00.000Z",
		}

		let captured: string[] | undefined
		await page.route(`**/posts/${postId}`, async (route) => {
			const method = route.request().method()
			if (method === "GET") {
				await route.fulfill({
					status: 200,
					contentType: "application/json",
					body: JSON.stringify(mockPost),
				})
				return
			}
			if (method === "PUT") {
				captured = (route.request().postDataJSON()?.image_urls ?? []) as string[]
				await route.fulfill({
					status: 200,
					contentType: "application/json",
					body: JSON.stringify({ ...mockPost, image_urls: [] }),
				})
				return
			}
			await route.continue()
		})

		await page.goto(`/edit-post/${postId}`)
		await expect(page.getByPlaceholder("Enter post title")).toHaveValue(mockPost.title, { timeout: 20000 })
		await expect(page.getByTestId("post-image-previews").locator("img")).toHaveCount(1)

		await page.getByTestId("post-image-remove-0").click()
		await expect(page.getByTestId("post-image-previews")).toHaveCount(0)

		const postNow = page.getByRole("button", { name: "Post Now" }).first()
		await Promise.all([
			page.waitForResponse((res) => res.url().includes(`/posts/${postId}`) && res.request().method() === "PUT"),
			postNow.click(),
		])

		expect(captured).toEqual([])
	})
})