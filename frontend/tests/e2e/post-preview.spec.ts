import { test, expect, type Page } from "@playwright/test"
import {
	fillPostForm,
	gotoNewPost,
	MOCK_AUTH_USER,
	openDesktopPreview,
	setupAuthenticatedPostEditor,
	uploadPostImage,
} from "./helpers/post-form"

const PREVIEW_CONTENT
	= "**bold** preview line\n- list item one\nTopics: #nft and #design"

const MOBILE_VIEWPORT = { width: 390, height: 844 }

async function assertPreviewContent(page: Page, title: string) {
	const modal = page.getByTestId("post-preview-modal")
	await expect(modal.getByRole("heading", { name: title })).toBeVisible()
	await expect(modal.locator("strong")).toHaveText("bold")
	await expect(modal.locator("ul")).toBeVisible()
	await expect(modal.locator("li", { hasText: "list item one" })).toBeVisible()
	await expect(modal.getByRole("link", { name: "#nft" })).toHaveAttribute("href", "/?search=%23nft")
	await expect(modal.getByRole("link", { name: "#design" })).toHaveAttribute(
		"href",
		"/?search=%23design",
	)
	await expect(modal.getByText(MOCK_AUTH_USER.username)).toBeVisible()
}

test.describe("Post publication preview", () => {
	test.beforeEach(async ({ page }) => {
		await setupAuthenticatedPostEditor(page)
	})

	test("Preview on /posts/new shows form content without POST", async ({ page }) => {
		let postRequestCount = 0

		await page.route("**/posts", async (route) => {
			if (route.request().method() === "POST") {
				postRequestCount += 1
			}
			await route.continue()
		})

		await gotoNewPost(page)
		await fillPostForm(page, "Preview e2e title", PREVIEW_CONTENT)
		await openDesktopPreview(page)
		await assertPreviewContent(page, "Preview e2e title")

		expect(postRequestCount).toBe(0)
		await expect(page).toHaveURL(/\/posts\/new$/)
	})

	test("Closing preview via X keeps form values", async ({ page }) => {
		await gotoNewPost(page)
		await fillPostForm(page, "Keep after close", PREVIEW_CONTENT)
		await openDesktopPreview(page)

		await page.getByTestId("post-preview-close").click()
		await expect(page.getByTestId("post-preview-modal")).toHaveCount(0)
		await expect(page.getByPlaceholder("Enter post title")).toHaveValue("Keep after close")
	})

	test("Closing preview via Escape keeps form values", async ({ page }) => {
		await gotoNewPost(page)
		await fillPostForm(page, "Escape close title", PREVIEW_CONTENT)
		await openDesktopPreview(page)

		await page.keyboard.press("Escape")
		await expect(page.getByTestId("post-preview-modal")).toHaveCount(0)
		await expect(page.getByPlaceholder("Enter post title")).toHaveValue("Escape close title")
	})

	test("Closing preview via backdrop keeps form values", async ({ page }) => {
		await gotoNewPost(page)
		await fillPostForm(page, "Backdrop close title", PREVIEW_CONTENT)
		await openDesktopPreview(page)

		await page.getByTestId("post-preview-modal-backdrop").click({ position: { x: 8, y: 8 } })
		await expect(page.getByTestId("post-preview-modal")).toHaveCount(0)
		await expect(page.getByPlaceholder("Enter post title")).toHaveValue("Backdrop close title")
	})

	test("Reopening preview reflects unsaved title changes", async ({ page }) => {
		await gotoNewPost(page)
		await fillPostForm(page, "First preview title", PREVIEW_CONTENT)
		await openDesktopPreview(page)
		await page.getByTestId("post-preview-close").click()

		await page.getByPlaceholder("Enter post title").fill("Updated preview title")
		await openDesktopPreview(page)
		await assertPreviewContent(page, "Updated preview title")
	})

	test("Hashtag click keeps preview open, stays on editor, opens search in new tab", async ({ page }) => {
		await gotoNewPost(page)
		await fillPostForm(page, "Hashtag preview title", "Discuss #nft today")
		await openDesktopPreview(page)

		const popupPromise = page.waitForEvent("popup")
		await page.getByTestId("post-preview-modal").getByRole("link", { name: "#nft" }).click()

		const popup = await popupPromise
		await expect(popup).toHaveURL(/\?search=%23nft/)
		await expect(page.getByTestId("post-preview-modal")).toHaveCount(1)
		await expect(page).toHaveURL(/\/posts\/new$/)
		await expect(page.getByPlaceholder("Enter post title")).toHaveValue("Hashtag preview title")
	})

	test("Uploaded image is visible in preview", async ({ page }) => {
		await gotoNewPost(page)
		await fillPostForm(page, "Image preview title", PREVIEW_CONTENT)
		await uploadPostImage(page)
		await openDesktopPreview(page)

		await expect(page.getByTestId("post-preview-modal").getByAltText("Image preview title")).toBeVisible()
	})

	test("Preview on /edit-post/:id uses loaded post content", async ({ page }) => {
		const postId = "021e2bcf-df5c-4460-9203-f6fc019afd4b"
		const mockPost = {
			id: postId,
			title: "Edit preview e2e title",
			content: "Loaded content with #beta hashtag for preview modal.",
			preview: "Loaded content with #beta",
			author_id: MOCK_AUTH_USER.id,
			author_username: MOCK_AUTH_USER.username,
			author_avatar: "",
			published_at: "2026-01-01T00:00:00.000Z",
			comments_count: 0,
			image_urls: [] as string[],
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
		await openDesktopPreview(page)

		const modal = page.getByTestId("post-preview-modal")
		await expect(modal.getByRole("heading", { name: mockPost.title })).toBeVisible()
		await expect(modal.getByRole("link", { name: "#beta" })).toHaveAttribute("href", "/?search=%23beta")
		await expect(modal.getByText(MOCK_AUTH_USER.username)).toBeVisible()
	})
})

test.describe("Post publication preview — mobile", () => {
	test.use({ viewport: MOBILE_VIEWPORT })

	test.beforeEach(async ({ page }) => {
		await setupAuthenticatedPostEditor(page)
	})

	test("Bottom Preview button opens the same modal", async ({ page }) => {
		await gotoNewPost(page)
		await fillPostForm(page, "Mobile preview title", PREVIEW_CONTENT)

		const previewButton = page.getByRole("button", { name: "Preview" })
		await expect(previewButton).toBeVisible()
		await previewButton.click()

		await assertPreviewContent(page, "Mobile preview title")
		await page.getByTestId("post-preview-close").click()
		await expect(page.getByTestId("post-preview-modal")).toHaveCount(0)
	})
})
