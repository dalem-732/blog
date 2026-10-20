import { test, expect, type Page } from "@playwright/test"
import { clickHeaderSignIn, mockLoginSuccess } from "./helpers/auth-modal"
import { acceptAuthAgreements } from "./helpers/registration"
import { setAuthToken } from "./helpers/posts-list"

const MOCK_USER = {
	id: "00000000-0000-0000-0000-000000000001",
	email: "user@example.com",
	username: "user",
	role: "user",
}

async function mockProfilePosts(page: Page) {
	await page.route("**/users/me/posts**", async (route) => {
		if (route.request().method() === "GET") {
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify({ items: [], total: 0 }),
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
				body: JSON.stringify({ items: [], total: 0 }),
			})
			return
		}

		await route.continue()
	})
}

test("Guest on protected /profile sees auth modal and protected content hidden", async ({ page }) => {
	await page.goto("/profile")
	await expect(page).toHaveURL(/\/profile$/)
	await expect(page.getByTestId("auth-modal")).toBeVisible()
	await expect(page.getByText("Profile Information").first()).not.toBeVisible()
})

test("Guest on protected /posts/new sees auth modal and page remains on /posts/new", async ({ page }) => {
	await page.goto("/posts/new")
	await expect(page).toHaveURL(/\/posts\/new$/)
	await expect(page.getByTestId("auth-modal")).toBeVisible()
	await expect(page.getByText("Create New Post").first()).not.toBeVisible()
})

test("Login from protected /profile stays on /profile, closes modal and shows profile content", async ({ page }) => {
	// Cookie-модель: до логина GET /users/me отдаёт 401 (гость на /profile
	// видит модалку), после успешного POST /auth/login — 200 (сессия жива).
	await mockLoginSuccess(page, MOCK_USER)
	await mockProfilePosts(page)

	await page.goto("/profile")
	await expect(page).toHaveURL(/\/profile$/)
	const modal = page.getByTestId("auth-modal").first()
	await expect(modal).toBeVisible()

	await modal.locator('input[name="email"]').fill("user@example.com")
	await modal.locator('input[name="password"]').fill("Abcdefghijk1!")
	await modal.getByTestId("sign-in-btn").first().click({ force: true })

	await expect(page.getByTestId("auth-modal")).toHaveCount(0)
	await expect(page).toHaveURL(/\/profile$/)
	await expect(page.getByText("Profile Information").first()).toBeVisible()
})

test(
	"Registration from protected /profile stays on /profile and shows confirmation message as guest",
	async ({ page }) => {
		await page.route("**/auth/register", async (route) => {
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify({
					id: "00000000-0000-0000-0000-000000000002",
					email: "new-user@example.com",
					username: "newuser",
				}),
			})
		})

		await page.goto("/profile")
		await expect(page).toHaveURL(/\/profile$/)
		const modal = page.getByTestId("auth-modal").first()
		await expect(modal).toBeVisible()

		await modal.getByTestId("auth-tab-signup").first().click({ force: true })
		await modal.getByLabel("Nickname").fill("newuser")
		await modal.getByLabel("Email").fill("new-user@example.com")
		await modal.locator('input[name="password"]').fill("Abcdefghijk1!")
		await modal.locator('input[name="confirm_password"]').fill("Abcdefghijk1!")
		await acceptAuthAgreements(modal)
		await modal.locator('button:has-text("Create Account")').first().click({ force: true })

		await expect(
			page.getByText("Registration successful! Check your email for confirmation.").first(),
		).toBeVisible()
		await expect(page).toHaveURL(/\/profile$/)
		await expect(page.getByTestId("header-signin-btn")).toBeVisible()
	})

test("Guest on /profile clicking header Sign in after dismiss keeps single auth modal", async ({ page }) => {
	await page.goto("/profile", { waitUntil: "domcontentloaded" })
	await expect(page).toHaveURL(/\/profile$/)
	await expect(page.getByTestId("auth-modal")).toBeVisible({ timeout: 20000 })

	const modal = page.getByTestId("auth-modal").first()
	await modal.getByTestId("auth-modal-close").click()
	await expect(page.getByTestId("auth-modal")).toHaveCount(0)
	await expect(page.getByTestId("protected-guest-sign-in")).toBeVisible()

	await clickHeaderSignIn(page)
	await expect(page.getByTestId("auth-modal")).toHaveCount(1)
})

test(
	"Close auth modal on /profile keeps URL, shows sign-in prompt and keeps protected content hidden",
	async ({ page }) => {
		await page.goto("/profile")
		await expect(page).toHaveURL(/\/profile$/)
		const modal = page.getByTestId("auth-modal").first()
		await expect(modal).toBeVisible()

		await modal.getByTestId("auth-modal-close").click()
		await expect(page.getByTestId("auth-modal")).toHaveCount(0)
		await expect(page).toHaveURL(/\/profile$/)
		await expect(page.getByText("Profile Information").first()).not.toBeVisible()
		await expect(page.getByTestId("protected-guest-sign-in")).toBeVisible()
		await page.getByTestId("protected-guest-sign-in").click()
		await expect(page.getByTestId("auth-modal")).toBeVisible()
	})

test("Guest switching protected routes reopens auth modal", async ({ page }) => {
	await page.goto("/profile", { waitUntil: "domcontentloaded" })
	const modal = page.getByTestId("auth-modal").first()
	await expect(modal).toBeVisible({ timeout: 20_000 })
	await modal.getByTestId("auth-modal-close").click()
	await expect(page.getByTestId("auth-modal")).toHaveCount(0)

	await page.goto("/settings", { waitUntil: "domcontentloaded" })
	await expect(page).toHaveURL(/\/settings$/)
	await expect(page.getByTestId("auth-modal")).toBeVisible({ timeout: 20_000 })
	await expect(page.getByText("Hide Online Status").first()).not.toBeVisible()
})

test("Guest on / does not auto-open auth modal and shows home content", async ({ page }) => {
	await page.goto("/")
	await expect(page.getByTestId("auth-modal")).toHaveCount(0)
})

test("Logged in user on /profile does not see auth modal", async ({ page }) => {
	await setAuthToken(page)
	await page.route("**/users/me", async (route) => {
		const url = new URL(route.request().url())
		if (!url.pathname.endsWith("/users/me")) {
			await route.continue()
			return
		}

		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify(MOCK_USER),
		})
	})
	await mockProfilePosts(page)
	await page.goto("/profile")
	await expect(page.getByTestId("auth-modal")).toHaveCount(0)
	await expect(page).toHaveURL(/\/profile$/)
	await expect(page.getByText("Profile Information").first()).toBeVisible()
})