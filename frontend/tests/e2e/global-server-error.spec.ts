import { test, expect, type Page } from "@playwright/test"
import { routeFeedPostsList, setAuthToken } from "./helpers/posts-list"
import { mockPostByIdError, waitForGetPostById } from "./helpers/post-page"

const mockUser = {
	id: "00000000-0000-0000-0000-0000000000a1",
	email: "user-a@example.com",
	username: "user-a",
	role: "user",
}

const editPostId = "021e2bcf-df5c-4460-9203-f6fc019afd4b"

async function clickHeaderSignIn(page: Page) {
	const button = page.getByTestId("header-signin-btn").first()
	await button.waitFor({ state: "visible", timeout: 20000 })
	await button.click({ timeout: 20000 })
}

async function mockCurrentUser(page: Page) {
	await page.route("**/users/me", async (route) => {
		const url = new URL(route.request().url())
		if (!url.pathname.endsWith("/users/me")) {
			await route.continue()
			return
		}

		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify(mockUser),
		})
	})
}

async function waitForFeedPosts500(page: Page) {
	return page.waitForResponse((res) => {
		if (res.request().method() !== "GET") {
			return false
		}
		const { pathname } = new URL(res.url())
		return pathname.endsWith("/posts") && res.status() === 500
	})
}

async function expectGlobalServerError(page: Page) {
	await expect(page.getByRole("heading", { name: "Internal Server Error" })).toBeVisible({ timeout: 20000 })
}

test.describe("Global HTTP 500 handling", () => {
	test("shows ServerErrorState on / without changing URL", async ({ page }) => {
		await routeFeedPostsList(page, async (route) => {
			await route.fulfill({
				status: 500,
				contentType: "application/json",
				body: JSON.stringify({ detail: "Server error" }),
			})
		})

		await page.goto("/")
		await expect(page).toHaveURL(/\/$/)
		await expectGlobalServerError(page)
		await expect(page.getByTestId("header-signin-btn").first()).toBeVisible()
	})

	test("shows ServerErrorState on /profile without changing URL", async ({ page }) => {
		await setAuthToken(page)
		await mockCurrentUser(page)
		await page.route("**/users/me/posts**", async (route) => {
			if (route.request().method() !== "GET") {
				await route.continue()
				return
			}
			await route.fulfill({
				status: 500,
				contentType: "application/json",
				body: JSON.stringify({ detail: "Server error" }),
			})
		})

		await page.goto("/profile")
		await expect(page).toHaveURL(/\/profile$/)
		await expectGlobalServerError(page)
	})

	test("shows ServerErrorState on /edit-post/:id without changing URL", async ({ page }) => {
		await setAuthToken(page)
		await mockCurrentUser(page)
		await mockPostByIdError(page, editPostId, 500, "Server error")

		await Promise.all([
			waitForGetPostById(page, editPostId, { status: 500 }),
			page.goto(`/edit-post/${editPostId}`, { waitUntil: "domcontentloaded" }),
		])
		await expect(page).toHaveURL(new RegExp(`/edit-post/${editPostId}$`))
		await expectGlobalServerError(page)
		await expect(page.getByPlaceholder("Enter post title")).toHaveCount(0)
	})

	test("login submit with 500 keeps modal and shows inline error", async ({ page }) => {
		await page.route("**/auth/login", async (route) => {
			await route.fulfill({
				status: 500,
				contentType: "application/json",
				body: JSON.stringify({ detail: "Internal server error" }),
			})
		})

		await page.goto("/")
		await clickHeaderSignIn(page)
		const modal = page.getByTestId("auth-modal").first()
		await modal.waitFor({ state: "visible" })
		await modal.locator('input[name="email"]').fill("user@example.com")
		await modal.locator('input[name="password"]').fill("Abcdefghijk1!")
		await modal.getByTestId("sign-in-btn").first().click({ force: true })

		await expect(modal).toBeVisible()
		await expect(modal.locator(".text-rose-700, .text-red-800").first()).toBeVisible()
		await expect(page.getByRole("heading", { name: "Internal Server Error" })).toHaveCount(0)
	})

	test("GET /posts 404 does not show global ServerErrorState", async ({ page }) => {
		await routeFeedPostsList(page, async (route) => {
			await route.fulfill({
				status: 404,
				contentType: "application/json",
				body: JSON.stringify({ detail: "Not found" }),
			})
		})

		await page.goto("/")
		await expect(page).toHaveURL(/\/$/)
		await expect(page.getByRole("heading", { name: "Internal Server Error" })).toHaveCount(0)
		await expect(page.getByRole("button", { name: "Try again" })).toBeVisible({ timeout: 20000 })
	})

	test("GET /posts network error does not show global ServerErrorState", async ({ page }) => {
		await routeFeedPostsList(page, async (route) => {
			await route.abort("failed")
		})

		await page.goto("/")
		await expect(page).toHaveURL(/\/$/)
		await expect(page.getByRole("heading", { name: "Internal Server Error" })).toHaveCount(0)
		await expect(page.getByRole("button", { name: "Try again" })).toBeVisible({ timeout: 20000 })
	})

	test("Try again reloads page and restores feed after 500 is cleared", async ({ page }) => {
		let return500 = true
		await routeFeedPostsList(page, async (route) => {
			if (return500) {
				await route.fulfill({
					status: 500,
					contentType: "application/json",
					body: JSON.stringify({ detail: "Server error" }),
				})
				return
			}
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify({ items: [], total: 0 }),
			})
		})

		await Promise.all([
			waitForFeedPosts500(page),
			page.goto("/"),
		])
		await expectGlobalServerError(page)

		return500 = false
		await page.getByRole("button", { name: "Try again" }).click()
		await expect(page.getByRole("heading", { name: "Internal Server Error" })).toHaveCount(0, { timeout: 20000 })
		await expect(page.getByText("No posts yet").or(page.locator("article"))).toBeVisible({ timeout: 20000 })
	})
})