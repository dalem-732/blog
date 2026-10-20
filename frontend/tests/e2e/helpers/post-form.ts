import { expect, type Page } from "@playwright/test"
import { MOCK_AUTH_USER } from "./auth-modal"
import { setAuthToken, waitForUsersMeGet } from "./posts-list"

export { MOCK_AUTH_USER }

export async function setupAuthenticatedPostEditor(page: Page, user = MOCK_AUTH_USER) {
	await setAuthToken(page)
	await page.route("**/users/me", async (route) => {
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify(user),
		})
	})
}

export async function gotoNewPost(page: Page) {
	const usersMe = waitForUsersMeGet(page)
	await page.goto("/posts/new", { waitUntil: "domcontentloaded" })
	await usersMe
}

export async function fillPostForm(page: Page, title: string, content: string) {
	await expectCreatePostFormVisible(page)
	await page.getByPlaceholder("Enter post title").fill(title)
	await setPostEditorContent(page, content)
}

export async function setPostEditorContent(page: Page, content: string) {
	const editor = page.locator(".CodeMirror").first()
	await editor.waitFor({ timeout: 15000 })
	await page.evaluate((text) => {
		const element = document.querySelector(".CodeMirror") as HTMLElement & {
			CodeMirror?: { setValue: (value: string) => void }
		}
		element?.CodeMirror?.setValue(text)
	}, content)
}

export async function expectCreatePostFormVisible(page: Page) {
	await expect(page.getByPlaceholder("Enter post title")).toBeVisible({ timeout: 20000 })
}

export async function expectPostEditorContent(page: Page, expectedContent: string) {
	const editor = page.locator(".CodeMirror").first()
	await editor.waitFor({ timeout: 20000 })
	await expect(page.locator(".CodeMirror-code")).toContainText(expectedContent, { timeout: 20000 })
}

export async function expectPostFormBackButton(page: Page) {
	await expect(page.getByRole("button", { name: /←?\s*Back/ }).first()).toBeVisible({ timeout: 20000 })
}

export async function openDesktopPreview(page: Page) {
	const previewButton = page.getByRole("button", { name: "Preview" }).first()
	await expect(previewButton).toBeVisible()
	await previewButton.click()
	await expect(page.getByTestId("post-preview-modal")).toBeVisible()
}

export async function uploadPostImage(page: Page) {
	const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
	const pngBuffer = Buffer.concat([pngHeader, Buffer.alloc(32)])

	await page.locator('input[type="file"]').setInputFiles({
		name: "preview.png",
		mimeType: "image/png",
		buffer: pngBuffer,
	})
}