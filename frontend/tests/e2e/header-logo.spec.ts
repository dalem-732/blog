import { test, expect, type Page } from "@playwright/test"
import {
	mockCurrentUser,
	mockPostsApi,
	mockProfilePostsApi,
	setAuthToken,
} from "./helpers/posts-list"

const MOCK_USER = {
	id: "00000000-0000-0000-0000-000000000001",
	email: "user@example.com",
	username: "user",
	role: "user",
}

function headerLogoLink(page: Page) {
	return page.getByRole("link", { name: "Go to homepage" })
}

async function mockAuthenticatedUser(page: Page) {
	await setAuthToken(page)
	await mockCurrentUser(page, MOCK_USER)
	await mockProfilePostsApi(page)
}

test.describe("Header logo — desktop navigation", () => {
	test.beforeEach(async ({ page }) => {
		await mockPostsApi(page, [])
	})

	test("Guest on public page clicks logo and navigates to /", async ({ page }) => {
		await page.goto("/about")
		await expect(page).toHaveURL(/\/about$/)

		await headerLogoLink(page).click()

		await expect(page).toHaveURL(/\/$/)
	})

	test("Authenticated user on /profile clicks logo and navigates to /", async ({ page }) => {
		await mockAuthenticatedUser(page)
		await page.goto("/profile")
		await expect(page).toHaveURL(/\/profile$/)

		await headerLogoLink(page).click()

		await expect(page).toHaveURL(/\/$/)
	})

	test("Authenticated user on /posts/new clicks logo and navigates to /", async ({ page }) => {
		await mockAuthenticatedUser(page)
		await page.goto("/posts/new")
		await expect(page).toHaveURL(/\/posts\/new$/)

		await headerLogoLink(page).click()

		await expect(page).toHaveURL(/\/$/)
	})

	test("Guest on / repeated logo click keeps URL on /", async ({ page }) => {
		await page.goto("/")
		await expect(page).toHaveURL(/\/$/)

		await headerLogoLink(page).click()

		await expect(page).toHaveURL(/\/$/)
	})
})

test.describe("Header logo — mobile", () => {
	test.beforeEach(async ({ page }) => {
		await page.setViewportSize({ width: 375, height: 667 })
		await mockPostsApi(page, [])
	})

	test("Logo link is hidden on mobile", async ({ page }) => {
		await page.goto("/")
		await expect(headerLogoLink(page)).toHaveCount(0)
	})
})
