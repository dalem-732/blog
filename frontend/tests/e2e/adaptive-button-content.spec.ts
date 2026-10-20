import { test, expect } from "@playwright/test"
import { clickHeaderSignIn, getAuthModal, mockPostsList } from "./helpers/auth-modal"

const RUSSIAN_LABELS: Record<string, string> = {
	"New post": "Новый пост",
	"Sign in": "Войти в аккаунт",
	"Sign In": "Авторизация",
	"Sign Up": "Зарегистрироваться",
}

test("длинные русские подписи остаются внутри кнопок и не наезжают друг на друга", async ({ page }) => {
	await mockPostsList(page, [])
	await page.goto("/")
	await page.getByTestId("header-signin-btn").waitFor({ state: "visible" })

	await page.evaluate((labels) => {
		for (const button of document.querySelectorAll("button")) {
			const key = button.textContent?.replace(/\s+/g, " ").trim() ?? ""
			if (labels[key]) {
				button.textContent = labels[key]
			}
		}
	}, RUSSIAN_LABELS)

	expect(await page.evaluate((labels) => {
		const expected = new Set(Object.values(labels))
		const buttons = [...document.querySelectorAll("button")].filter((button) => {
			const text = button.textContent?.replace(/\s+/g, " ").trim() ?? ""
			const rect = button.getBoundingClientRect()
			return expected.has(text) && rect.width > 0 && rect.height > 0
		})
		const issues: string[] = []
		for (const button of buttons) {
			if (button.scrollWidth > button.clientWidth + 1 || button.scrollHeight > button.clientHeight + 1) {
				issues.push(`overflow "${button.textContent?.trim()}"`)
			}
		}
		if (buttons.length >= 2) {
			const a = buttons[0].getBoundingClientRect()
			const b = buttons[1].getBoundingClientRect()
			const overlap = a.left < b.right - 0.5 && a.right > b.left + 0.5
				&& a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5
			if (overlap) {
				issues.push(`overlap "${buttons[0].textContent?.trim()}" / "${buttons[1].textContent?.trim()}"`)
			}
		}
		return issues
	}, RUSSIAN_LABELS)).toEqual([])

	await clickHeaderSignIn(page)
	const modal = await getAuthModal(page)
	await expect(modal.getByTestId("auth-tab-signin")).toBeVisible()

	await modal.evaluate((root, labels) => {
		for (const button of root.querySelectorAll("button")) {
			const key = button.textContent?.replace(/\s+/g, " ").trim() ?? ""
			if (labels[key]) {
				button.textContent = labels[key]
			}
		}
	}, RUSSIAN_LABELS)

	expect(await modal.evaluate((root, labels) => {
		const expected = new Set(Object.values(labels))
		const buttons = [...root.querySelectorAll("button")].filter((button) => {
			const text = button.textContent?.replace(/\s+/g, " ").trim() ?? ""
			const rect = button.getBoundingClientRect()
			return expected.has(text) && rect.width > 0 && rect.height > 0
		})
		const issues: string[] = []
		for (const button of buttons) {
			if (button.scrollWidth > button.clientWidth + 1 || button.scrollHeight > button.clientHeight + 1) {
				issues.push(`overflow "${button.textContent?.trim()}"`)
			}
		}
		if (buttons.length >= 2) {
			const a = buttons[0].getBoundingClientRect()
			const b = buttons[1].getBoundingClientRect()
			const overlap = a.left < b.right - 0.5 && a.right > b.left + 0.5
				&& a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5
			if (overlap) {
				issues.push(`overlap "${buttons[0].textContent?.trim()}" / "${buttons[1].textContent?.trim()}"`)
			}
		}
		return issues
	}, RUSSIAN_LABELS)).toEqual([])
})
