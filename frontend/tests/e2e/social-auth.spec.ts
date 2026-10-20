import { test, expect } from "@playwright/test"
import { createRequire } from "node:module"
import { MOCK_AUTH_USER } from "./helpers/auth-modal"
import { acceptAuthAgreements } from "./helpers/registration"
import { setAuthToken } from "./helpers/posts-list"

const require = createRequire(import.meta.url)
const { getDevServerUrl } = require("../../scripts/e2e-env.cjs")

test.describe("Social login via Yandex", () => {
	test("login modal shows social login button", async ({ page }) => {
		await page.goto("/")
		await page.getByTestId("header-signin-btn").click()
		const modal = page.getByTestId("auth-modal")
		await expect(modal).toBeVisible()
		const yandexButton = modal.getByRole("button", { name: /Yandex/i })
		await expect(yandexButton).toBeVisible()
	})

	test("clicking Yandex button redirects to Yandex OAuth start", async ({ page }) => {
		await page.goto("/")
		await page.getByTestId("header-signin-btn").click()
		const modal = page.getByTestId("auth-modal")
		await acceptAuthAgreements(modal)

		await page.route("**/auth/oauth/yandex/start", (route) => {
			route.fulfill({
				status: 302,
				headers: {
					Location: "https://oauth.yandex.ru/authorize?client_id=xxx",
				},
			})
		})
		await modal.getByRole("button", { name: /Yandex/i }).click()
		await expect(page).toHaveURL(/oauth.yandex.ru/)
	})

	test("social callback success redirects to home and confirms session via GET /users/me", async ({ page }) => {
		// В cookie-only модели backend уже поставил HttpOnly cookie на шаге
		// oauth callback (до этого редиректа) — completeSocialLogin() на
		// фронте просто подтверждает сессию через GET /users/me, никакого
		// отдельного /auth/refresh за токеном больше нет.
		await page.route("**/users/me", (route) => {
			route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify({
					...MOCK_AUTH_USER,
					has_password: false,
				}),
			})
		})

		// Убираем &code=mock-code – бэкенд редиректит без code
		await page.goto("/auth/social/callback?status=success")

		await expect(page).toHaveURL("/")
		await expect(
			page.getByTestId("header-profile-btn").or(page.getByTestId("header-profile-btn-mobile")),
		).toBeVisible({ timeout: 20_000 })
	})

	test("social callback error shows error message", async ({ page }) => {
		await page.goto("/auth/social/callback?status=error")

		await expect(page.getByText("We couldn't complete sign-in. Try another method.")).toBeVisible()
		await expect(page.getByRole("button", { name: "Go to Home" })).toBeVisible()

		await page.getByRole("button", { name: "Go to Home" }).click()
		await expect(page).toHaveURL("/")
	})

	test("social-only user sees Set Password in settings", async ({ page }) => {
		await setAuthToken(page)
		await page.route("**/users/me", (route) => {
			route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify({
					...MOCK_AUTH_USER,
					has_password: false,
				}),
			})
		})

		await page.goto("/settings")

		const setPasswordButton = page.getByRole("button", { name: "Set Password" }).first()
		await expect(setPasswordButton).toBeVisible()

		await expect(page.getByText("Change Password")).toHaveCount(0)

		await setPasswordButton.click()

		const accordionContent = page.locator("div").filter({ has: setPasswordButton }).first()
		const formInside = accordionContent.locator("form")

		await expect(formInside.getByPlaceholder("Current Password")).toHaveCount(0)
	})
})

test.describe("Social login via VK", () => {
	test("VK button redirects to backend auth endpoint", async ({ page }) => {
		await page.goto("/")
		await page.getByTestId("header-signin-btn").click()
		const modal = page.getByTestId("auth-modal")
		await expect(modal).toBeVisible()
		await acceptAuthAgreements(modal)

		const vkButton = modal.getByRole("button", { name: /VK/i })
		await expect(vkButton).toBeEnabled()
		await Promise.all([
			page.waitForURL(/\/auth\/oauth\/vk\/start/),
			vkButton.click(),
		])
	})

	test("VK callback success (with email) redirects to home and confirms session", async ({ page }) => {
		// Как и у Yandex: к моменту редиректа на /auth/social/callback
		// backend уже выставил HttpOnly cookie — фронт только подтверждает
		// сессию через GET /users/me.
		await page.route("**/users/me", (route) => {
			route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify({
					...MOCK_AUTH_USER,
					has_password: false,
				}),
			})
		})

		await page.goto("/auth/social/callback?status=success")

		await expect(page).toHaveURL("/")
		await expect(
			page.getByTestId("header-profile-btn").or(page.getByTestId("header-profile-btn-mobile")),
		).toBeVisible({ timeout: 20_000 })
	})

	test("VK without email: shows complete-email form and native submit logs the user in", async ({ page }) => {
		// backend/routes/oauth.py: без email в профиле VK редиректит на
		// /auth/social/complete-email?token=<pending_token> вместо выпуска сессии.
		await page.route("**/auth/oauth/vk/callback*", async (route) => {
			await route.fulfill({
				status: 302,
				headers: {
					location: "/auth/social/complete-email?token=pending-token",
				},
			})
		})

		await page.goto("/auth/oauth/vk/callback?code=test&state=test")
		await page.waitForURL(/\/auth\/social\/complete-email\?token=.+/, { timeout: 5000 })

		// Заголовок формы на SocialCompleteEmailPage — "Complete Your Registration"
		// (тот же заголовок, что и на обычной CompleteEmailPage).
		await expect(page.getByText("Complete Your Registration")).toBeVisible({ timeout: 5000 })

		const emailInput = page.locator('input[name="email"]')
		await expect(emailInput).toBeVisible()
		await emailInput.fill("user@example.com")

		// POST /auth/oauth/vk/complete-email — обычная HTML-форма (нативный
		// submit, полная навигация), не fetch. Backend в успешном случае
		// сразу ставит cookies и редиректит на /auth/social/callback?status=success
		// (см. _issue_session_redirect в routes/oauth.py).
		// Форма POST-ит на API-origin (BASE_URL), поэтому в 302 нужен
		// абсолютный адрес фронтенда — как у настоящего бэкенда
		// (_issue_session_redirect в routes/oauth.py). Относительный путь
		// резолвился бы против :8000 и уходил в 404 mock-backend.
		await page.route("**/auth/oauth/vk/complete-email*", async (route) => {
			await route.fulfill({
				status: 302,
				headers: {
					location: `${getDevServerUrl()}/auth/social/callback?status=success`,
				},
			})
		})
		await page.route("**/users/me", (route) => {
			route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify({
					...MOCK_AUTH_USER,
					has_password: false,
				}),
			})
		})

		await page.locator('[data-testid="complete-email-form"] button[type="submit"]').click()

		await expect(page).toHaveURL("/", { timeout: 30_000 })
		await expect(
			page.getByTestId("header-profile-btn").or(page.getByTestId("header-profile-btn-mobile")),
		).toBeVisible({ timeout: 20_000 })
	})
})
