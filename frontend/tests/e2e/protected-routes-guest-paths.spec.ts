import { test, expect } from "@playwright/test"

const EDIT_POST_ID = "00000000-0000-0000-0000-000000000001"

const guestProtectedPaths = [
	{ path: "/settings", url: /\/settings$/, hidden: "Hide Online Status" },
	{ path: "/saved", url: /\/saved$/, hidden: "No saved posts yet" },
	{ path: `/edit-post/${EDIT_POST_ID}`, url: new RegExp(`/edit-post/${EDIT_POST_ID}$`), hidden: "Edit Post" },
] as const

// Гость = отсутствие сессионной cookie. Playwright даёт свежий browser
// context без cookies по умолчанию, поэтому отдельный сброс не нужен —
// mock-backend вернёт 401 на GET /users/me, и bootstrapSession() уйдёт
// в гостевое состояние сам.

for (const { path, url, hidden } of guestProtectedPaths) {
	test(`Guest on protected ${path} — auth modal, URL kept, content hidden`, async ({ page }) => {
		await page.goto(path, { waitUntil: "domcontentloaded" })
		await expect(page).toHaveURL(url)
		await expect(page.getByTestId("auth-modal")).toBeVisible({ timeout: 20000 })
		await expect(page.getByText(hidden).first()).not.toBeVisible()
	})
}