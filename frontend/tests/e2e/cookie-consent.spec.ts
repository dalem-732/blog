import { test, expect } from "@playwright/test"
import { mockPostsApi } from "./helpers/posts-list"

// Глобальный storageState в playwright.config.ts помечает согласие как уже
// данное, чтобы баннер не перехватывал клики в остальных тестах. Здесь он
// нужен видимым, поэтому стартуем с пустого storage.
test.use({ storageState: { cookies: [], origins: [] } })

const banner = (page: import("@playwright/test").Page) => page.getByTestId("cookie-consent")

test.describe("Cookie consent banner", () => {
	test.beforeEach(async ({ page }) => {
		await mockPostsApi(page, [])
	})

	test("Guest sees the banner and accept hides it for the next visits", async ({ page }) => {
		await page.goto("/")
		await expect(banner(page)).toBeVisible()

		await page.getByTestId("cookie-consent-accept").click()
		await expect(banner(page)).toHaveCount(0)

		await page.reload()
		await expect(page.getByRole("contentinfo")).toBeVisible()
		await expect(banner(page)).toHaveCount(0)
	})

	test("Banner links to the cookie policy page", async ({ page }) => {
		await page.goto("/")
		await banner(page).getByRole("link").click()

		await expect(page).toHaveURL(/\/cookie-policy$/)
		await expect(page.getByRole("heading", { level: 1, name: "Cookie Policy" })).toBeVisible()
	})

	test("Locale drives the banner and the policy page language", async ({ browser }) => {
		const context = await browser.newContext({ locale: "ru-RU" })
		const page = await context.newPage()
		await mockPostsApi(page, [])
		await page.goto("/")

		await expect(banner(page)).toContainText("Мы используем файлы Cookie")
		await expect(page.getByTestId("cookie-consent-accept")).toHaveText("Принять")

		await banner(page).getByRole("link").click()
		await expect(
			page.getByRole("heading", { level: 1, name: "Политика использования Cookie" }),
		).toBeVisible()

		await context.close()
	})
})
