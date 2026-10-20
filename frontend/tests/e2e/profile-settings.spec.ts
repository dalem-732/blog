// tests/e2e/profile-settings.spec.ts
import { test, expect, type Page, type Route } from "@playwright/test"
import { gotoSettings, setAuthToken } from "./helpers/posts-list"

const MOCK_USER = {
	id: "00000000-0000-0000-0000-000000000001",
	email: "user@example.com",
	username: "user",
	role: "user",
	has_password: true,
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

async function setupAuthenticatedUser(page: Page, user: Record<string, unknown> = MOCK_USER) {
	await setAuthToken(page)

	await page.route("**/users/me", async (route) => {
		const url = new URL(route.request().url())
		if (!url.pathname.endsWith("/users/me")) {
			await route.continue()
			return
		}

		const method = route.request().method()
		if (method === "GET") {
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify(user),
			})
			return
		}
		if (method === "PUT") {
			const payload = route.request().postDataJSON() as Record<string, unknown>
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify({ ...user, ...payload }),
			})
			return
		}
		await route.continue()
	})

	await mockProfilePosts(page)
}

const VALID_NEW_PASSWORD = "Abcdefghijk1!"
const PASSWORD_HELPER_SNIPPET = "Include at least one special character:"

async function openChangePasswordForm(page: Page) {
	await setupAuthenticatedUser(page)
	await gotoSettings(page)
	await page.getByRole("button", { name: "Change Password" }).click()
	await page.locator('input[name="current_password"]').waitFor({ state: "visible" })
	await expect(page.locator('input[name="current_password"]')).toBeVisible()
}

async function mockChangePasswordRoute(page: Page, handler: (route: Route) => Promise<void>) {
	await page.route("**/users/me/password", handler)
}

const updatePasswordButton = (page: Page) => page.getByRole("button", { name: "Update Password" })

async function fillChangePasswordFields(
	page: Page,
	fields: { current: string; password: string; confirm: string },
) {
	const fieldNames = ["current_password", "password", "confirm_password"] as const
	const values = [fields.current, fields.password, fields.confirm]
	for (const [index, name] of fieldNames.entries()) {
		const input = page.locator(`input[name="${name}"]`)
		await input.fill(values[index])
		await input.blur()
	}
}

async function openDeleteAccountForm(page: Page) {
	await setupAuthenticatedUser(page)
	await gotoSettings(page)
	await page.getByRole("button", { name: "Delete Account" }).click()
	await page
		.getByText("Your account and all associated data will be permanently deleted. This cannot be undone.")
		.waitFor({ state: "visible", timeout: 60000 })
}

async function mockDeleteAccountRoute(page: Page, handler: (route: Route) => Promise<void>) {
	await page.route("**/users/me/deletion", handler)
}

const permanentlyDeleteButton = (page: Page) =>
	page.getByRole("button", { name: "Permanently Delete My Account" })

async function fillDeletePasswordField(page: Page, password: string) {
	const input = page.locator('input[name="delete_current_password"]')
	await input.fill(password)
	await input.blur()
}

test.describe("Settings (/settings)", () => {
	test("Guest sees auth modal and settings content is hidden", async ({ page }) => {
		await page.goto("/settings")
		await expect(page).toHaveURL(/\/settings$/)
		await expect(page.getByTestId("auth-modal")).toBeVisible()
		await expect(page.getByText("Hide Online Status").first()).not.toBeVisible()
	})

	test("Authenticated user sees Account section and no Notifications/Save button", async ({ page }) => {
		await setupAuthenticatedUser(page)
		await page.goto("/settings")
		await expect(page.getByTestId("auth-modal")).toHaveCount(0)
		await expect(page.locator("main").getByText("Settings", { exact: true })).toBeVisible()
		await expect(page.getByRole("heading", { name: "Notifications" })).toHaveCount(0)
		await expect(page.getByRole("button", { name: "Save", exact: true })).toHaveCount(0)
		await expect(page.getByRole("heading", { name: "Account" })).toBeVisible()
	})

	test("Settings Save button is hidden (no Save button)", async ({ page }) => {
		await setupAuthenticatedUser(page)
		await page.goto("/settings")
		await expect(page.getByRole("button", { name: "Save", exact: true })).toHaveCount(0)
	})

	test("Notifications block is hidden; preferences are not shown", async ({ page }) => {
		await setupAuthenticatedUser(page)
		await page.goto("/settings")
		await expect(page.getByRole("heading", { name: "Notifications" })).toHaveCount(0)
		await expect(page.getByRole("checkbox", { name: "Chat Notifications" })).toHaveCount(0)
		await expect(page.getByRole("checkbox", { name: "Like Notifications" })).toHaveCount(0)
		await expect(page.getByRole("checkbox", { name: "Push Notifications" })).toHaveCount(0)
		await expect(page.getByRole("button", { name: "Save", exact: true })).toHaveCount(0)
	})

	test("Settings accordion Change Password expands without leaving page", async ({ page }) => {
		await openChangePasswordForm(page)
		await expect(page.getByPlaceholder("Current Password").first()).toBeVisible()
		await expect(page.getByPlaceholder("New Password", { exact: true })).toBeVisible()
		await expect(page.getByPlaceholder("Confirm", { exact: true })).toBeVisible()
		await expect(page).toHaveURL(/\/settings$/)
	})

	test("Change Password shows helper text for allowed special characters", async ({ page }) => {
		await openChangePasswordForm(page)
		await expect(page.getByText(PASSWORD_HELPER_SNIPPET).first()).toBeVisible()
	})

	test("Change Password - generate password fills new and confirm fields", async ({ page }) => {
		await openChangePasswordForm(page)
		await page.getByRole("button", { name: "Generate New Password" }).click()
		const password = await page.locator('input[name="password"]').inputValue()
		const confirm = await page.locator('input[name="confirm_password"]').inputValue()
		expect(password.length).toBeGreaterThanOrEqual(12)
		expect(password).toBe(confirm)
		expect(password.toLowerCase()).not.toContain("user")
	})

	test("Change Password - Update Password disabled until all fields are valid", async ({ page }) => {
		await openChangePasswordForm(page)
		await expect(updatePasswordButton(page)).toBeDisabled()
		await page.locator('input[name="current_password"]').fill("Oldpassword1!$")
		await page.locator('input[name="current_password"]').blur()
		await expect(updatePasswordButton(page)).toBeDisabled()
		await fillChangePasswordFields(page, {
			current: "Oldpassword1!$",
			password: VALID_NEW_PASSWORD,
			confirm: VALID_NEW_PASSWORD,
		})
		await expect(updatePasswordButton(page)).toBeEnabled()
	})

	test("Change Password - invalid short password shows validation without API call", async ({ page }) => {
		let passwordChangeCalls = 0
		await mockChangePasswordRoute(page, async (route) => {
			passwordChangeCalls += 1
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify({ detail: "should not be called" }),
			})
		})
		await openChangePasswordForm(page)
		await fillChangePasswordFields(page, {
			current: "Oldpassword1!$",
			password: "short",
			confirm: "short",
		})
		await expect(page.getByText("Password must contain at least 12 characters").first()).toBeVisible()
		await expect(updatePasswordButton(page)).toBeDisabled()
		expect(passwordChangeCalls).toBe(0)
	})

	test("Change Password - mismatched confirmation shows validation without API call", async ({ page }) => {
		let passwordChangeCalls = 0
		await mockChangePasswordRoute(page, async (route) => {
			passwordChangeCalls += 1
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify({ detail: "should not be called" }),
			})
		})
		await openChangePasswordForm(page)
		await fillChangePasswordFields(page, {
			current: "Oldpassword1!$",
			password: VALID_NEW_PASSWORD,
			confirm: "Otherpassword1!$",
		})
		await expect(page.getByText("Passwords do not match").first()).toBeVisible()
		await expect(updatePasswordButton(page)).toBeDisabled()
		expect(passwordChangeCalls).toBe(0)
	})

	test("Change Password - email in password shows validation without API call", async ({ page }) => {
		let passwordChangeCalls = 0
		await mockChangePasswordRoute(page, async (route) => {
			passwordChangeCalls += 1
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify({ detail: "should not be called" }),
			})
		})
		await openChangePasswordForm(page)
		await fillChangePasswordFields(page, {
			current: "Oldpassword1!$",
			password: "MySecretuser1!$",
			confirm: "MySecretuser1!$",
		})
		await expect(page.getByText("Password cannot contain your email").first()).toBeVisible()
		await expect(updatePasswordButton(page)).toBeDisabled()
		expect(passwordChangeCalls).toBe(0)
	})

	test("Change Password - success shows message and clears form", async ({ page }) => {
		await mockChangePasswordRoute(page, async (route) => {
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify({ detail: "Password changed" }),
			})
		})
		await openChangePasswordForm(page)

		await page.locator('input[name="current_password"]').fill("Oldpassword1!$")
		await page.locator('input[name="current_password"]').blur()
		await page.locator('input[name="password"]').fill(VALID_NEW_PASSWORD)
		await page.locator('input[name="password"]').blur()
		await page.locator('input[name="confirm_password"]').fill(VALID_NEW_PASSWORD)
		await page.locator('input[name="confirm_password"]').blur()

		await expect(page.locator(".text-red-700")).toHaveCount(0, { timeout: 5000 })
		await expect(updatePasswordButton(page)).toBeEnabled({ timeout: 5000 })

		const form = page.locator("form").filter({ has: page.locator('input[name="password"]') }).first()

		const [response] = await Promise.all([
			page.waitForResponse(
				(res) => res.url().includes("/users/me/password") && res.request().method() === "PUT",
				{ timeout: 15000 }
			),
			form.evaluate((form: HTMLFormElement) => form.requestSubmit()),
		])

		expect(response.status()).toBe(200)
		await expect(page.getByText("Password updated successfully!").first()).toBeVisible({ timeout: 15000 })
		await expect(page.locator('input[name="current_password"]')).toHaveValue("")
		await expect(page.locator('input[name="password"]')).toHaveValue("")
		await expect(page.locator('input[name="confirm_password"]')).toHaveValue("")
	})

	test("Change Password - wrong current password shows English server error", async ({ page }) => {
		await mockChangePasswordRoute(page, async (route) => {
			await route.fulfill({
				status: 400,
				contentType: "application/json",
				body: JSON.stringify({ detail: "Неверный текущий пароль" }),
			})
		})
		await openChangePasswordForm(page)

		await page.locator('input[name="current_password"]').fill("Wrongpassword1!$")
		await page.locator('input[name="current_password"]').blur()
		await page.locator('input[name="password"]').fill(VALID_NEW_PASSWORD)
		await page.locator('input[name="password"]').blur()
		await page.locator('input[name="confirm_password"]').fill(VALID_NEW_PASSWORD)
		await page.locator('input[name="confirm_password"]').blur()

		await expect(page.locator(".text-red-700")).toHaveCount(0, { timeout: 5000 })
		await expect(updatePasswordButton(page)).toBeEnabled({ timeout: 5000 })

		const form = page.locator("form").filter({ has: page.locator('input[name="password"]') }).first()

		const [response] = await Promise.all([
			page.waitForResponse(
				(res) => res.url().includes("/users/me/password") && res.request().method() === "PUT",
				{ timeout: 15000 }
			),
			form.evaluate((form: HTMLFormElement) => form.requestSubmit()),
		])

		expect(response.status()).toBe(400)
		await expect(page.getByText("Current password is incorrect.").first()).toBeVisible({ timeout: 15000 })
	})

	test("Settings accordion Delete Account expands without leaving page", async ({ page }) => {
		await openDeleteAccountForm(page)
		await expect(
			page.getByText("Your account and all associated data will be permanently deleted. This cannot be undone.").
				first(),
		).toBeVisible()
		await expect(permanentlyDeleteButton(page)).toBeVisible()
		await expect(page).toHaveURL(/\/settings$/)
	})

	test("Delete Account - wrong current password shows English server error", async ({ page }) => {
		await mockDeleteAccountRoute(page, async (route) => {
			if (route.request().method() !== "POST") {
				await route.continue()
				return
			}
			await route.fulfill({
				status: 400,
				contentType: "application/json",
				body: JSON.stringify({ detail: "Неверный текущий пароль" }),
			})
		})
		await openDeleteAccountForm(page)
		await fillDeletePasswordField(page, "Wrongpassword1!$")
		await permanentlyDeleteButton(page).click()
		await expect(page.getByText("Current password is incorrect.").first()).toBeVisible()
		await expect(page).toHaveURL(/\/settings$/)
	})

	test("Delete Account - success redirects to homepage and clears session", async ({ page }) => {
		await mockDeleteAccountRoute(page, async (route) => {
			if (route.request().method() !== "POST") {
				await route.continue()
				return
			}
			const body = route.request().postDataJSON() as Record<string, string>
			expect(body).toEqual({ current_password: "Oldpassword1!$" })
			await route.fulfill({ status: 204, body: "" })
		})
		await openDeleteAccountForm(page)
		await fillDeletePasswordField(page, "Oldpassword1!$")
		await permanentlyDeleteButton(page).click()
		await expect(page).toHaveURL(/\/$/)
		await expect(page.getByTestId("header-signin-btn")).toBeVisible()
	})

	test("Settings Close button navigates to homepage", async ({ page }) => {
		await setupAuthenticatedUser(page)
		await page.goto("/settings")
		await page.getByRole("button", { name: "Close" }).click()
		await expect(page).toHaveURL(/\/$/)
	})
})