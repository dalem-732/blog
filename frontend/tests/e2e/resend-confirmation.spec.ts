import { test, expect, type Page } from "@playwright/test"
import { clickHeaderSignIn, waitForGuestHeader } from "./helpers/auth-modal"
import { acceptAuthAgreements } from "./helpers/registration"

async function openAuthModal(page: Page) {
	await clickHeaderSignIn(page)
	const modal = page.getByTestId("auth-modal").first()
	await modal.waitFor({ state: "visible" })
	return modal
}

async function openResendFromForgotPassword(page: Page) {
	const modal = await openAuthModal(page)
	await modal.getByRole("button", { name: "Forgot password?" }).click()
	await modal.getByRole("button", { name: "Resend confirmation email" }).click()
	await expect(modal.getByRole("heading", { name: "Resend Confirmation" })).toBeVisible()
	return modal
}

test.beforeEach(async ({ page }) => {
	await page.goto("/", { waitUntil: "domcontentloaded" })
	await waitForGuestHeader(page)
})

test("Resend confirmation - sign in tab has no resend link", async ({ page }) => {
	const modal = await openAuthModal(page)
	await expect(modal.getByRole("button", { name: "Resend confirmation email" })).toHaveCount(0)
	await expect(modal.getByRole("button", { name: "Forgot password?" })).toBeVisible()
})

test("Resend confirmation - success from forgot password hint", async ({ page }) => {
	await page.route("**/auth/resend-confirmation**", async (route) => {
		if (route.request().method() !== "POST") {
			await route.continue()
			return
		}
		const body = route.request().postDataJSON() as { email?: string }
		expect(body?.email).toBe("user@example.com")
		expect(route.request().url()).not.toContain("email=")

		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({ detail: "Confirmation sent" }),
		})
	})

	const modal = await openResendFromForgotPassword(page)
	await modal.getByLabel("Email").fill("user@example.com")
	await modal.getByRole("button", { name: "Send Confirmation" }).click()

	await expect(page.getByText("Confirmation Email Sent").first()).toBeVisible()
	await expect(page.getByText("Check your inbox for the verification link.").first()).toBeVisible()
})

test("Resend confirmation - already confirmed shows english error", async ({ page }) => {
	await page.route("**/auth/resend-confirmation**", async (route) => {
		if (route.request().method() !== "POST") {
			await route.continue()
			return
		}
		await route.fulfill({
			status: 400,
			contentType: "application/json",
			body: JSON.stringify({ detail: "Email уже подтверждён" }),
		})
	})

	const modal = await openResendFromForgotPassword(page)
	await modal.getByLabel("Email").fill("confirmed@example.com")
	await modal.getByRole("button", { name: "Send Confirmation" }).click()

	await expect(page.getByText("This email is already confirmed. You can sign in.").first()).toBeVisible()
	await expect(page.getByText("Confirmation Email Sent")).toHaveCount(0)
})

test("Resend confirmation - unknown email shows same success screen", async ({ page }) => {
	await page.route("**/auth/resend-confirmation**", async (route) => {
		if (route.request().method() !== "POST") {
			await route.continue()
			return
		}
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({ detail: "Если email зарегистрирован, письмо отправлено повторно." }),
		})
	})

	const modal = await openResendFromForgotPassword(page)
	await modal.getByLabel("Email").fill("unknown@example.com")
	await modal.getByRole("button", { name: "Send Confirmation" }).click()

	await expect(page.getByText("Confirmation Email Sent").first()).toBeVisible()
	await expect(page.getByText("Check your inbox for the verification link.").first()).toBeVisible()
	await expect(page.getByText("No account found with this email.")).toHaveCount(0)
})

test("Resend confirmation - back to login returns to sign in form", async ({ page }) => {
	const modal = await openResendFromForgotPassword(page)
	await modal.getByRole("button", { name: "Back to Login" }).click()
	await expect(modal.getByTestId("sign-in-btn")).toBeVisible()
	await expect(modal.getByRole("heading", { name: "Resend Confirmation" })).toHaveCount(0)
})

test("Resend confirmation - after registration success prefills email", async ({ page }) => {
	await page.route("**/auth/register", async (route) => {
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({
				id: "00000000-0000-0000-0000-000000000001",
				email: "new-user@example.com",
				username: "newuser",
			}),
		})
	})
	await page.route("**/auth/resend-confirmation**", async (route) => {
		if (route.request().method() !== "POST") {
			await route.continue()
			return
		}
		const body = route.request().postDataJSON() as { email?: string }
		expect(body?.email).toBe("new-user@example.com")

		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({ detail: "Confirmation sent" }),
		})
	})

	const modal = await openAuthModal(page)
	await modal.getByTestId("auth-tab-signup").first().click({ force: true })

	await page.getByLabel("Nickname").fill("newuser")
	await page.getByLabel("Email").fill("new-user@example.com")
	await modal.locator('input[name="password"]').fill("Abcdefghijk1!")
	await modal.locator('input[name="confirm_password"]').fill("Abcdefghijk1!")
	await acceptAuthAgreements(modal)
	await modal.locator('button:has-text("Create Account")').first().click({ force: true })

	await expect(page.getByText("Registration successful! Check your email for confirmation.").first()).toBeVisible()
	await modal.getByRole("button", { name: "Resend confirmation email" }).click()

	await expect(modal.getByRole("heading", { name: "Resend Confirmation" })).toBeVisible()
	await expect(modal.getByLabel("Email")).toHaveValue("new-user@example.com")

	await modal.getByRole("button", { name: "Send Confirmation" }).click()
	await expect(page.getByText("Confirmation Email Sent").first()).toBeVisible()
})
