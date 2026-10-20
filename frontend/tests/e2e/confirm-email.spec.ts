import { test, expect, type Page, type Route } from "@playwright/test"

async function routeVerifyEmail(
	page: Page,
	handler: (route: Route) => Promise<void>,
) {
	await page.route("**/auth/verify-email**", async (route) => {
		if (route.request().method() !== "GET") {
			await route.continue()
			return
		}
		await handler(route)
	})
}

test.describe("Confirm email page", () => {
	test("valid token — success, один GET, редирект и модалка входа", async ({ page }) => {
		let verifyCalls = 0

		await routeVerifyEmail(page, async (route) => {
			verifyCalls += 1
			const url = new URL(route.request().url())
			expect(url.searchParams.get("token")).toBe("valid-token")

			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify({ message: "Почта успешно подтверждена!" }),
			})
		})

		await page.goto("/confirm-email?token=valid-token", { waitUntil: "domcontentloaded" })

		await expect(page.getByRole("heading", { name: "Email Confirmed" })).toBeVisible()
		await expect(page.getByText("Your email has been confirmed. You can sign in now.")).toBeVisible()
		expect(verifyCalls).toBe(1)

		await expect(page).toHaveURL(/\/$/, { timeout: 10000 })
		await expect(page.getByTestId("auth-modal")).toBeVisible({ timeout: 20000 })
	})

	test("без token — нет запроса verify, экран ошибки", async ({ page }) => {
		let verifyCalls = 0

		await routeVerifyEmail(page, async () => {
			verifyCalls += 1
		})

		await page.goto("/confirm-email", { waitUntil: "domcontentloaded" })

		await expect(page.getByText("Invalid or missing confirmation link.")).toBeVisible()
		await expect(page.getByRole("button", { name: "Back to Login" })).toBeVisible()
		expect(verifyCalls).toBe(0)
	})

	test("API 400 невалидный токен — EN на странице, без глобального ServerErrorState", async ({ page }) => {
		await routeVerifyEmail(page, async (route) => {
			await route.fulfill({
				status: 400,
				contentType: "application/json",
				body: JSON.stringify({ detail: "Неверный или истекший токен" }),
			})
		})

		await page.goto("/confirm-email?token=bad-token", { waitUntil: "domcontentloaded" })

		await expect(page.getByText("This confirmation link is invalid or has expired.")).toBeVisible()
		await expect(page.getByRole("heading", { name: "Internal Server Error" })).toHaveCount(0)
	})

	test("API 500 — inline-ошибка на странице, без глобального ServerErrorState", async ({ page }) => {
		await routeVerifyEmail(page, async (route) => {
			await route.fulfill({
				status: 500,
				contentType: "application/json",
				body: JSON.stringify({ detail: "Internal server error" }),
			})
		})

		await page.goto("/confirm-email?token=server-error", { waitUntil: "domcontentloaded" })

		await expect(page.getByRole("heading", { name: "Confirmation Failed" })).toBeVisible()
		await expect(page.getByRole("heading", { name: "Internal Server Error" })).toHaveCount(0)
	})

	test("Back to Login — переход на / и модалка входа", async ({ page }) => {
		await page.goto("/confirm-email", { waitUntil: "domcontentloaded" })
		await page.getByRole("button", { name: "Back to Login" }).click()

		await expect(page).toHaveURL(/\/$/)
		await expect(page.getByTestId("auth-modal")).toBeVisible()
	})
})
