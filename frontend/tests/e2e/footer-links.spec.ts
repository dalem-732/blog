import { test, expect } from "@playwright/test"
import { mockCurrentUser, mockPostsApi, setAuthToken } from "./helpers/posts-list"

const INFO_STUB_PAGES = [
	{ path: "/about", label: "About Us", heading: "About Us" },
	{ path: "/careers", label: "Careers / Jobs", heading: "Careers / Jobs" },
	{ path: "/press", label: "Press", heading: "Press" },
	{ path: "/blog", label: "Blog", heading: "Blog" },
	{ path: "/terms", label: "Terms of Service", heading: "Terms of Service" },
	{ path: "/privacy", label: "Privacy Policy", heading: "Политика конфиденциальности / Privacy Policy" },
	{
		path: "/personal-data-policy",
		label: "Personal Data Processing Policy",
		heading: "Политика обработки персональных данных / Personal Data Processing Policy",
	},
	{ path: "/cookie-policy", label: "Cookie Policy", heading: "Cookie Policy" },
	{ path: "/guidelines", label: "Community Guidelines", heading: "Community Guidelines" },
	{ path: "/contact", label: "Contact Us", heading: "Contact Us" },
] as const

const MOCK_USER = {
	id: "00000000-0000-0000-0000-000000000001",
	email: "user@example.com",
	username: "user",
	role: "user",
}

function footer(page: import("@playwright/test").Page) {
	return page.getByRole("contentinfo")
}

test.describe("Footer info stub pages — direct navigation", () => {
	for (const { path, heading } of INFO_STUB_PAGES) {
		test(`Guest ${path} shows "${heading}", not 404`, async ({ page }) => {
			await page.goto(path, { waitUntil: "domcontentloaded" })
			await expect(page).toHaveURL(new RegExp(`${path}$`))
			await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible({ timeout: 20_000 })
			await expect(page.getByText("Page not found")).toHaveCount(0)
		})
	}

	test("Guest /help shows help page, not 404", async ({ page }) => {
		await page.goto("/help", { waitUntil: "domcontentloaded" })
		await expect(page).toHaveURL(/\/help$/)
		await expect(page.getByRole("heading", { level: 1, name: "Need help?" })).toBeVisible()
		await expect(page.getByText("Page not found")).toHaveCount(0)
	})
})

test.describe("Footer link navigation from home", () => {
	test.beforeEach(async ({ page }) => {
		await mockPostsApi(page, [])
		await page.goto("/")
	})

	for (const { label, heading } of INFO_STUB_PAGES) {
		test(`click "${label}" opens stub with heading "${heading}"`, async ({ page }) => {
			await footer(page).getByRole("link", { name: label }).click()
			await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible()
			await expect(page.getByText("Page not found")).toHaveCount(0)
		})
	}

	test("click Help opens help page", async ({ page }) => {
		await footer(page).getByRole("link", { name: "Help" }).click()
		await expect(page).toHaveURL(/\/help$/)
		await expect(page.getByRole("heading", { level: 1, name: "Need help?" })).toBeVisible()
	})

	test("click Home from info page returns to feed", async ({ page }) => {
		await page.goto("/about")
		await footer(page).getByRole("link", { name: "Home" }).click()
		await expect(page).toHaveURL(/\/$/)
	})

	test("Guest footer hides Saved and Settings", async ({ page }) => {
		const footerEl = footer(page)
		await expect(footerEl.getByRole("link", { name: "Saved" })).toHaveCount(0)
		await expect(footerEl.getByRole("link", { name: "Settings" })).toHaveCount(0)
	})

	test("Authenticated footer shows Saved and Settings", async ({ page }) => {
		await setAuthToken(page)
		await mockCurrentUser(page, MOCK_USER)
		await mockPostsApi(page, [])
		await page.goto("/")
		const footerEl = footer(page)
		await expect(footerEl.getByRole("link", { name: "Saved" })).toBeVisible()
		await expect(footerEl.getByRole("link", { name: "Settings" })).toBeVisible()
	})
})

test.describe("Sidebar menu", () => {
	test.beforeEach(async ({ page }) => {
		await mockPostsApi(page, [])
		await page.goto("/")
	})

	test("Guest desktop sidebar hides Explore, Saved and Settings", async ({ page }) => {
		// Desktop sidebar is the accessible complementary; header mobile <aside> stays in DOM with md:hidden.
		const sidebar = page.getByRole("complementary")
		await expect(sidebar.getByRole("link", { name: "Explore" })).toHaveCount(0)
		await expect(sidebar.getByRole("link", { name: "Saved" })).toHaveCount(0)
		await expect(sidebar.getByRole("link", { name: "Settings" })).toHaveCount(0)
	})

	test("Guest mobile menu hides Explore, Saved and Settings", async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 })
		await page.locator('button[title="Toggle menu"]:visible').click()
		const mobileMenu = page.locator("header aside")
		await expect(mobileMenu.getByRole("link", { name: "Explore" })).toHaveCount(0)
		await expect(mobileMenu.getByRole("link", { name: "Saved" })).toHaveCount(0)
		await expect(mobileMenu.getByRole("link", { name: "Settings" })).toHaveCount(0)
	})

	test("Guest mobile menu overlay click closes menu", async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 })
		await page.locator('button[title="Toggle menu"]:visible').click()
		const mobileMenu = page.locator("header aside")
		await expect(mobileMenu.getByRole("link", { name: "Home" })).toBeVisible()
		await page.getByRole("button", { name: "Close menu" }).click()
		// Menu stays mounted for exit animation; closed state is aria-hidden.
		await expect(mobileMenu).toHaveAttribute("aria-hidden", "true")
	})
})

test("Unknown path inside app layout shows 404 page", async ({ page }) => {
	await page.goto("/footer-e2e-unknown-path")
	await expect(page.getByRole("heading", { level: 1, name: /Page not found/i })).toBeVisible()
})

test("Direct navigation to removed /explore route shows 404 page", async ({ page }) => {
	await page.goto("/explore")
	await expect(page.getByRole("heading", { level: 1, name: /Page not found/i })).toBeVisible()
})