import { test, expect } from "@playwright/test"
import {
	clickHeaderNewPostDesktop,
	clickHeaderNewPostMobile,
	clickHeaderSignIn,
	mockLoginSuccess,
	mockPostsList,
	submitAuthModalLogin,
} from "./helpers/auth-modal"
import { expectCreatePostFormVisible } from "./helpers/post-form"

const MOBILE_VIEWPORT = { width: 390, height: 844 }
const DESKTOP_VIEWPORT = { width: 1280, height: 800 }

test.describe("Guest create post redirect after login (#81)", () => {
	test.use({ viewport: DESKTOP_VIEWPORT })

	test("Header New post opens modal and login redirects to /posts/new", async ({ page }) => {
		await mockLoginSuccess(page)
		await page.goto("/")
		await clickHeaderNewPostDesktop(page)
		await expect(page.getByTestId("auth-modal")).toHaveCount(1)
		await submitAuthModalLogin(page)
		await expect(page).toHaveURL(/\/posts\/new$/)
		await expectCreatePostFormVisible(page)
		await expect(page.getByText("Create New Post").first()).toBeVisible()
	})

	test("Header Sign in login stays on current page", async ({ page }) => {
		await mockLoginSuccess(page)
		await page.goto("/")
		await clickHeaderSignIn(page)
		await submitAuthModalLogin(page)
		await expect(page).toHaveURL(/\/$/)
	})

	test("Empty feed Create your first posts login redirects to /posts/new", async ({ page }) => {
		await mockLoginSuccess(page)
		await mockPostsList(page, [])
		await page.goto("/")
		await page.getByRole("button", { name: "Create your first posts" }).click()
		await expect(page.getByTestId("auth-modal")).toHaveCount(1)
		await submitAuthModalLogin(page)
		await expect(page).toHaveURL(/\/posts\/new$/)
		await expectCreatePostFormVisible(page)
	})

	test("Direct /posts/new login shows create form", async ({ page }) => {
		await mockLoginSuccess(page)
		await page.goto("/posts/new")
		await expect(page).toHaveURL(/\/posts\/new$/)
		await expect(page.getByTestId("auth-modal")).toBeVisible()
		await submitAuthModalLogin(page)
		await expect(page.getByTestId("auth-modal")).toHaveCount(0)
		await expect(page).toHaveURL(/\/posts\/new$/)
		await expectCreatePostFormVisible(page)
	})
})

test.describe("Guest create post redirect after login (#81) — mobile", () => {
	test.use({ viewport: MOBILE_VIEWPORT })

	test("Mobile header New post icon opens modal and login redirects to /posts/new", async ({ page }) => {
		await mockLoginSuccess(page)
		await page.goto("/")
		await expect(page.getByTestId("header-signin-btn")).toHaveCount(0)
		await expect(page.getByTestId("header-new-post-btn")).toHaveCount(0)
		await clickHeaderNewPostMobile(page)
		await expect(page.getByTestId("auth-modal")).toHaveCount(1)
		await submitAuthModalLogin(page)
		await expect(page).toHaveURL(/\/posts\/new$/)
		await expectCreatePostFormVisible(page)
		await expect(page.getByText("New Post", { exact: true }).first()).toBeVisible()
	})
})
