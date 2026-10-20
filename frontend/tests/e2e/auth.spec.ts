import { test, expect } from "@playwright/test"
import { clickHeaderSignIn, waitForGuestHeader } from "./helpers/auth-modal"
import { ensureCheckboxChecked } from "./helpers/checkbox"
import { acceptAuthAgreements } from "./helpers/registration"

const registrationConflictMessage
	= "We couldn't complete registration. Check your details, "
	+ "or sign in if you already have an account."

test.beforeEach(async ({ page }) => {
	await page.goto("/", { waitUntil: "domcontentloaded" })
	await waitForGuestHeader(page)
})

test("Registration - generate password fills password and confirm fields", async ({ page }) => {
	await clickHeaderSignIn(page)
	const modal = page.getByTestId("auth-modal").first()
	await modal.waitFor({ state: "visible" })
	await modal.getByTestId("auth-tab-signup").first().click({ force: true })
	await page.getByLabel("Email").fill("genuser@example.com")

	await modal.getByRole("button", { name: "Randomize" }).click()

	const password = await modal.locator('input[name="password"]').inputValue()
	const confirm = await modal.locator('input[name="confirm_password"]').inputValue()
	expect(password.length).toBeGreaterThanOrEqual(12)
	expect(password).toBe(confirm)
	expect(password.toLowerCase()).not.toContain("genuser")
})

test("Registration - auth modal overlay scrolls on short viewport", async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 400 })
	await page.goto("/")
	await page.waitForLoadState("domcontentloaded")
	await page.evaluate(() => window.scrollTo(0, 0))

	const signInBtn = page.getByTestId("header-signin-btn").or(page.getByTestId("header-signin-btn-mobile")).first()
	await signInBtn.click()

	const overlay = page.getByTestId("auth-modal-overlay")
	await overlay.waitFor({ state: "visible" })

	await overlay.evaluate((el) => {
		el.scrollTop = el.scrollHeight
	})

	const modal = page.getByTestId("auth-modal").first()
	const signupMobileBtn = modal.getByTestId("auth-mobile-signup")
	await signupMobileBtn.click()

	await expect(modal.getByLabel("Nickname")).toBeVisible()
	await expect(overlay).toBeVisible()
})


test("Registration - Create Account and social disabled until agreements", async ({ page }) => {
	await clickHeaderSignIn(page)
	const modal = page.getByTestId("auth-modal").first()
	await modal.waitFor({ state: "visible" })

	await modal.getByTestId("auth-tab-signup").first().click({ force: true })
	const createBtn = modal.getByTestId("create-account-btn")
	const yandexBtn = modal.getByRole("button", { name: /Yandex/i })
	const vkBtn = modal.getByRole("button", { name: /VK/i })
	await expect(createBtn).toBeDisabled()
	await expect(yandexBtn).toBeDisabled()
	await expect(vkBtn).toBeDisabled()

	await page.getByLabel("Nickname").fill("tester")
	await page.getByLabel("Email").fill("tester@example.com")
	await modal.locator('input[name="password"]').fill("Abcdefghijk1!")
	await modal.locator('input[name="confirm_password"]').fill("Abcdefghijk1!")
	await expect(createBtn).toBeDisabled()
	await expect(yandexBtn).toBeDisabled()
	await expect(vkBtn).toBeDisabled()

	await ensureCheckboxChecked(modal, { name: "privacy_policy" })
	await expect(createBtn).toBeDisabled()
	await expect(yandexBtn).toBeDisabled()

	await acceptAuthAgreements(modal)
	await expect(createBtn).toBeEnabled()
	await expect(yandexBtn).toBeEnabled()
	await expect(vkBtn).toBeEnabled()
})

test("Registration - layout order Create Account → social → agreements", async ({ page }) => {
	await clickHeaderSignIn(page)
	const modal = page.getByTestId("auth-modal").first()
	await modal.waitFor({ state: "visible" })
	await modal.getByTestId("auth-tab-signup").first().click({ force: true })

	const order = await modal.evaluate((el) => {
		const create = el.querySelector('[data-testid="create-account-btn"]')
		const yandex = Array.from(el.querySelectorAll("button")).find((b) => /Yandex/i.test(b.textContent ?? ""))
		const privacy = el.querySelector('input[name="privacy_policy"]')
		if (!create || !yandex || !privacy) return null
		return {
			createBeforeYandex: Boolean(create.compareDocumentPosition(yandex) & Node.DOCUMENT_POSITION_FOLLOWING),
			yandexBeforePrivacy: Boolean(yandex.compareDocumentPosition(privacy) & Node.DOCUMENT_POSITION_FOLLOWING),
		}
	})
	expect(order).toEqual({ createBeforeYandex: true, yandexBeforePrivacy: true })
})

test("Registration - invalid short password shows validation message", async ({ page }) => {
	await clickHeaderSignIn(page)
	const modal = page.getByTestId("auth-modal").first()
	await modal.waitFor({ state: "visible" })
	await modal.getByTestId("auth-tab-signup").first().click({ force: true })
	await page.getByLabel("Nickname").fill("tester")
	await page.getByLabel("Email").fill("tester@example.com")
	await modal.locator('input[name="password"]').fill("short")
	await modal.locator('input[name="password"]').blur()
	await modal.locator('input[name="confirm_password"]').fill("short")
	await modal.locator('input[name="confirm_password"]').blur()

	await acceptAuthAgreements(modal)
	await expect(page.getByText("Password must contain at least 12 characters").first()).toBeVisible()
	await expect(modal.getByTestId("create-account-btn")).toBeDisabled()
})

test("Registration - policy links open in a new tab safely", async ({ page }) => {
	await clickHeaderSignIn(page)
	const modal = page.getByTestId("auth-modal").first()
	await modal.waitFor({ state: "visible" })
	await modal.getByTestId("auth-tab-signup").first().click({ force: true })

	const privacyLink = modal.getByRole("link", { name: "Privacy Policy" })
	await expect(privacyLink).toHaveAttribute("target", "_blank")
	await expect(privacyLink).toHaveAttribute("rel", /noopener/)
	await expect(privacyLink).toHaveAttribute("rel", /noreferrer/)

	const termsLink = modal.getByRole("link", { name: "Terms of Service" })
	await expect(termsLink).toHaveAttribute("target", "_blank")
	await expect(termsLink).toHaveAttribute("rel", /noopener/)
	await expect(termsLink).toHaveAttribute("rel", /noreferrer/)
})

test("Registration - API returns email taken (array) -> shows english message", async ({ page }) => {
	await page.route("**/auth/register", async (route) => {
		await route.fulfill({
			status: 422,
			contentType: "application/json",
			body: JSON.stringify({ detail: ["email: already registered"] }),
		})
	})

	await clickHeaderSignIn(page)
	const modal = page.getByTestId("auth-modal").first()
	await modal.waitFor({ state: "visible" })
	await modal.getByTestId("auth-tab-signup").first().click({ force: true })
	await page.getByLabel("Nickname").fill("tester")
	await page.getByLabel("Email").fill("taken@example.com")
	await modal.locator('input[name="password"]').fill("Abcdefghijk1!")
	await modal.locator('input[name="confirm_password"]').fill("Abcdefghijk1!")
	await acceptAuthAgreements(modal)
	const createBtn = modal.getByTestId("create-account-btn")
	await createBtn.scrollIntoViewIfNeeded()
	await createBtn.click()
	await expect(page.getByText(registrationConflictMessage).first()).toBeVisible()
})

test("Registration - API returns russian email taken -> shows registration conflict message", async ({ page }) => {
	await page.route("**/auth/register", async (route) => {
		await route.fulfill({
			status: 400,
			contentType: "application/json",
			body: JSON.stringify({ detail: "Пользователь с таким email уже существует" }),
		})
	})

	await clickHeaderSignIn(page)
	const modal = page.getByTestId("auth-modal").first()
	await modal.waitFor({ state: "visible" })
	await modal.getByTestId("auth-tab-signup").first().click({ force: true })
	await page.getByLabel("Nickname").fill("tester")
	await page.getByLabel("Email").fill("rus@example.com")
	await modal.locator('input[name="password"]').fill("Abcdefghijk1!")
	await modal.locator('input[name="confirm_password"]').fill("Abcdefghijk1!")
	await acceptAuthAgreements(modal)
	const createBtn = modal.getByTestId("create-account-btn")
	await createBtn.scrollIntoViewIfNeeded()
	await createBtn.click()
	await expect(page.getByText(registrationConflictMessage).first()).toBeVisible()
})

test("Login - Sign In disabled until form is valid; social needs agreements separately", async ({ page }) => {
	await clickHeaderSignIn(page)
	const modal = page.getByTestId("auth-modal").first()
	await modal.waitFor({ state: "visible" })

	const signInBtn = modal.getByTestId("sign-in-btn").first()
	const yandexBtn = modal.getByRole("button", { name: /Yandex/i })
	const vkBtn = modal.getByRole("button", { name: /VK/i })
	await expect(signInBtn).toBeDisabled()
	await expect(yandexBtn).toBeDisabled()
	await expect(vkBtn).toBeDisabled()

	await modal.locator('input[name="email"]').fill("user@example.com")
	await expect(signInBtn).toBeDisabled()

	await modal.locator('input[name="password"]').fill("Abcdefghijk1!")
	await modal.locator('input[name="password"]').blur()
	await expect(signInBtn).toBeEnabled()
	await expect(yandexBtn).toBeDisabled()
	await expect(vkBtn).toBeDisabled()

	await acceptAuthAgreements(modal)
	await expect(signInBtn).toBeEnabled()
	await expect(yandexBtn).toBeEnabled()
	await expect(vkBtn).toBeEnabled()
})

test("Login - layout order email → social → agreements", async ({ page }) => {
	await clickHeaderSignIn(page)
	const modal = page.getByTestId("auth-modal").first()
	await modal.waitFor({ state: "visible" })

	const order = await modal.evaluate((el) => {
		const email = el.querySelector('input[name="email"]')
		const yandex = Array.from(el.querySelectorAll("button")).find((b) => /Yandex/i.test(b.textContent ?? ""))
		const privacy = el.querySelector('input[name="privacy_policy"]')
		if (!email || !yandex || !privacy) return null
		return {
			emailBeforeYandex: Boolean(email.compareDocumentPosition(yandex) & Node.DOCUMENT_POSITION_FOLLOWING),
			yandexBeforePrivacy: Boolean(yandex.compareDocumentPosition(privacy) & Node.DOCUMENT_POSITION_FOLLOWING),
		}
	})
	expect(order).toEqual({ emailBeforeYandex: true, yandexBeforePrivacy: true })
})

test("Login - social oauth start navigates after agreements", async ({ page }) => {
	await clickHeaderSignIn(page)
	const modal = page.getByTestId("auth-modal").first()
	await modal.waitFor({ state: "visible" })
	await acceptAuthAgreements(modal)

	const yandexBtn = modal.getByRole("button", { name: /Yandex/i })
	await expect(yandexBtn).toBeEnabled()

	await Promise.all([
		page.waitForURL(/\/auth\/oauth\/yandex\/start/),
		yandexBtn.click(),
	])
})

test("Login - invalid credentials shows english error", async ({ page }) => {
	await page.route("**/auth/login", async (route) => {
		await route.fulfill({
			status: 401,
			contentType: "application/json",
			body: JSON.stringify({ detail: "Invalid credentials" }),
		})
	})

	await clickHeaderSignIn(page)
	const modal = page.getByTestId("auth-modal").first()
	await modal.waitFor({ state: "visible" })
	await modal.locator('input[name="email"]').fill("noone@example.com")
	await modal.locator('input[name="password"]').fill("Abcdefghijk1!")
	await modal.getByTestId("sign-in-btn").first().click({ force: true })

	await expect(modal).toBeVisible()
	const errorText = page.getByText("Invalid login or password.").first()
	await expect(errorText).toBeVisible({ timeout: 10000 })
})

test("Login - failed login then Sign Up prefills email, not nickname", async ({ page }) => {
	await page.route("**/auth/login", async (route) => {
		await route.fulfill({
			status: 401,
			contentType: "application/json",
			body: JSON.stringify({ detail: "Invalid credentials" }),
		})
	})

	await clickHeaderSignIn(page)
	const modal = page.getByTestId("auth-modal").first()
	await modal.waitFor({ state: "visible" })
	await modal.locator('input[name="email"]').fill("failed@example.com")
	await modal.locator('input[name="password"]').fill("Abcdefghijk1!")
	await modal.getByTestId("sign-in-btn").first().click({ force: true })

	await expect(modal.getByText("Invalid login or password.")).toBeVisible({ timeout: 10000 })
	await modal.getByTestId("auth-tab-signup").first().click({ force: true })

	await expect(modal.getByLabel("Email")).toHaveValue("failed@example.com")
	await expect(modal.getByLabel("Nickname")).toHaveValue("")
	await expect(modal.getByLabel("Nickname")).toHaveAttribute("autocomplete", "nickname")
})

test("Login - rate limit shows english block message", async ({ page }) => {
	await page.route("**/auth/login", async (route) => {
		await route.fulfill({
			status: 429,
			contentType: "application/json",
			body: JSON.stringify({ detail: "Слишком много попыток входа. Повторите через час." }),
		})
	})

	await clickHeaderSignIn(page)
	const modal = page.getByTestId("auth-modal").first()
	await modal.waitFor({ state: "visible" })
	await modal.locator('input[name="email"]').fill("user@example.com")
	await modal.locator('input[name="password"]').fill("Abcdefghijk1!")
	await modal.getByTestId("sign-in-btn").first().click({ force: true })

	await expect(modal).toBeVisible()
	const errorText = page.getByText("Too many login attempts. Try again in an hour.").first()
	await expect(errorText).toBeVisible({ timeout: 10000 })
})

test("Login - password visibility toggle switches input type", async ({ page }) => {
	await clickHeaderSignIn(page)
	const modal = page.getByTestId("auth-modal").first()
	await modal.waitFor({ state: "visible" })

	const passwordInput = modal.locator('input[name="password"]')
	const toggleButton = passwordInput.locator("..").getByRole("button")

	await expect(passwordInput).toHaveAttribute("type", "password")

	await toggleButton.click()
	await expect(passwordInput).toHaveAttribute("type", "text")

	await toggleButton.click()
	await expect(passwordInput).toHaveAttribute("type", "password")
})

test("Login - policy links open in a new tab safely", async ({ page }) => {
	await clickHeaderSignIn(page)
	const modal = page.getByTestId("auth-modal").first()
	await modal.waitFor({ state: "visible" })

	const privacyLink = modal.getByRole("link", { name: "Privacy Policy" })
	await expect(privacyLink).toHaveAttribute("target", "_blank")
	await expect(privacyLink).toHaveAttribute("rel", /noopener/)

	const termsLink = modal.getByRole("link", { name: "Terms of Service" })
	await expect(termsLink).toHaveAttribute("target", "_blank")
	await expect(termsLink).toHaveAttribute("rel", /noopener/)
})

test("Registration - success flow shows confirmation message", async ({ page }) => {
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

	await clickHeaderSignIn(page)
	const modal = page.getByTestId("auth-modal").first()
	await modal.waitFor({ state: "visible" })
	await modal.getByTestId("auth-tab-signup").first().click({ force: true })

	await page.getByLabel("Nickname").fill("newuser")
	await page.getByLabel("Email").fill("new-user@example.com")
	await modal.locator('input[name="password"]').fill("Abcdefghijk1!")
	await modal.locator('input[name="confirm_password"]').fill("Abcdefghijk1!")
	await acceptAuthAgreements(modal)

	const createBtn = modal.getByTestId("create-account-btn")
	await createBtn.scrollIntoViewIfNeeded()
	await createBtn.click()
	await expect(page.getByText("Registration successful! Check your email for confirmation.").first()).toBeVisible()
})

test("Login - success flow closes modal and updates header state", async ({ page }) => {
	await page.route("**/auth/login", async (route) => {
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({ access_token: "mock_access_token", refresh_token: "mock_refresh_token" }),
		})
	})
	await page.route("**/users/me", async (route) => {
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({
				id: "00000000-0000-0000-0000-000000000001",
				email: "user@example.com",
				username: "user",
				role: "user",
			}),
		})
	})

	await clickHeaderSignIn(page)
	const modal = page.getByTestId("auth-modal").first()
	await modal.waitFor({ state: "visible" })
	await modal.locator('input[name="email"]').fill("user@example.com")
	await modal.locator('input[name="password"]').fill("Abcdefghijk1!")
	await modal.getByTestId("sign-in-btn").first().click()

	await expect(page.getByTestId("auth-modal")).toHaveCount(0)
	await expect(page.getByTestId("header-signin-btn")).toHaveCount(0)
})

test("Forgot password - success flow shows sent state", async ({ page }) => {
	await page.route("**/auth/password-reset**", async (route) => {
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
			body: JSON.stringify({ detail: "If email is registered, instruction sent" }),
		})
	})

	await clickHeaderSignIn(page)
	const modal = page.getByTestId("auth-modal").first()
	await modal.waitFor({ state: "visible" })
	await modal.getByRole("button", { name: "Forgot password?" }).click()
	await modal.getByLabel("Email").fill("user@example.com")
	await modal.getByRole("button", { name: "Send Reset Link" }).click()

	await expect(page.getByText("Password Reset Link Sent").first()).toBeVisible()
})

test("Password reset confirm - success flow shows success state", async ({ page }) => {
	await page.route("**/auth/password-reset/confirm**", async (route) => {
		if (route.request().method() !== "POST") {
			await route.continue()
			return
		}
		const body = route.request().postDataJSON() as {
			token?: string
			new_password?: string
			confirm_password?: string
		}
		expect(body?.new_password).toBe("Abcdefghijk1!")
		expect(body?.confirm_password).toBe("Abcdefghijk1!")
		expect(body?.token).toBeTruthy()
		expect(route.request().url()).not.toMatch(/new_password=|confirm_password=|token=/)

		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({ detail: "Password updated" }),
		})
	})

	const payload = { type: "reset", exp: Math.floor(Date.now() / 1000) + 3600 }
	const base64 = btoa(JSON.stringify(payload))
	const token = `x.${base64}.y`

	await page.goto(`/auth/password-reset/confirm?token=${encodeURIComponent(token)}`, { waitUntil: "networkidle" })
	await expect(page.getByRole("heading", { name: "Set New Password" })).toBeVisible({ timeout: 20000 })
	await page.locator('input[name="password"]').fill("Abcdefghijk1!")
	await page.locator('input[name="confirm_password"]').fill("Abcdefghijk1!")
	await page.getByRole("button", { name: "Reset Password" }).click()

	await expect(
		page.getByText("Password reset successfully! You can now log in with your new password."),
	).toBeVisible({ timeout: 20000 })
})

test("Password reset confirm - generate password fills both fields", async ({ page }) => {
	const payload = { type: "reset", exp: Math.floor(Date.now() / 1000) + 3600 }
	const base64 = btoa(JSON.stringify(payload))
	const token = `x.${base64}.y`

	await page.goto(`/auth/password-reset/confirm?token=${encodeURIComponent(token)}`, { waitUntil: "networkidle" })
	await expect(page.getByRole("heading", { name: "Set New Password" })).toBeVisible({ timeout: 20000 })

	await page.getByRole("button", { name: "Randomize" }).click()

	const password = await page.locator('input[name="password"]').inputValue()
	const confirm = await page.locator('input[name="confirm_password"]').inputValue()
	expect(password.length).toBeGreaterThanOrEqual(12)
	expect(password).toBe(confirm)
})

test("Registration - invalid client form does not call /auth/register", async ({ page }) => {
	let registerCalls = 0
	await page.route("**/auth/register", async (route) => {
		registerCalls += 1
		await route.fulfill({
			status: 400,
			contentType: "application/json",
			body: JSON.stringify({ detail: "should not be called" }),
		})
	})

	await clickHeaderSignIn(page)
	const modal = page.getByTestId("auth-modal").first()
	await modal.waitFor({ state: "visible" })
	await modal.getByTestId("auth-tab-signup").first().click({ force: true })
	await page.getByLabel("Nickname").fill("tester")
	await page.getByLabel("Email").fill("tester@example.com")
	await modal.locator('input[name="password"]').fill("short")
	await modal.locator('input[name="password"]').blur()
	await modal.locator('input[name="confirm_password"]').fill("short")
	await modal.locator('input[name="confirm_password"]').blur()
	await acceptAuthAgreements(modal)
	await expect(page.getByText("Password must contain at least 12 characters").first()).toBeVisible()
	await expect(modal.getByTestId("create-account-btn")).toBeDisabled()

	await page.waitForTimeout(300)
	expect(registerCalls).toBe(0)
})

test("Registration - social oauth start navigates after agreements", async ({ page }) => {
	await clickHeaderSignIn(page)
	const modal = page.getByTestId("auth-modal").first()
	await modal.waitFor({ state: "visible" })
	await modal.getByTestId("auth-tab-signup").first().click({ force: true })
	await acceptAuthAgreements(modal)

	const vkBtn = modal.getByRole("button", { name: /VK/i })
	await expect(vkBtn).toBeEnabled()

	await Promise.all([
		page.waitForURL(/\/auth\/oauth\/vk\/start/),
		vkBtn.click(),
	])
})