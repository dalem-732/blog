import type { Page, Route } from "@playwright/test"
import { expect } from "@playwright/test"
import { createRequire } from "node:module"
import { applyServerListFilters } from "./serverListFilters"

const require = createRequire(import.meta.url)
const { getMockBackendUrl, getDevServerUrl } = require("../../../scripts/e2e-env.cjs")

export const adminUser = {
	id: "00000000-0000-0000-0000-0000000000a0",
	email: "admin@example.com",
	username: "admin",
	role: "admin",
}

function paginatedResponse(
	items: Array<Record<string, unknown>>,
	total: number,
) {
	return JSON.stringify({ items, total })
}

function isExactUsersMePath(pathname: string) {
	return pathname.endsWith("/users/me")
}

export function isFeedPostsListGet(url: URL, method: string) {
	if (method !== "GET") {
		return false
	}
	return url.pathname.endsWith("/posts")
}

function sliceByPagination(
	items: Array<Record<string, unknown>>,
	url: URL,
) {
	const skip = Number(url.searchParams.get("skip") || 0)
	const limit = Number(url.searchParams.get("limit") || 20)
	return items.slice(skip, skip + limit)
}

function filteredPageBody(
	posts: Array<Record<string, unknown>>,
	url: URL,
	total?: number,
	options?: Parameters<typeof applyServerListFilters>[2],
) {
	const filtered = applyServerListFilters(posts, url, options)
	const items = sliceByPagination(filtered, url)
	return paginatedResponse(items, total ?? filtered.length)
}

export function feedPageBody(
	posts: Array<Record<string, unknown>>,
	url: URL,
	total?: number,
) {
	return filteredPageBody(posts, url, total)
}

export const EMPTY_FEED_PAGE_BODY = JSON.stringify({ items: [], total: 0 })

function escapeRegExp(value: string) {
	return value.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)
}

/** URL, куда e2e Vite шлёт GET /posts (mock-backend, см. dev-with-mock.cjs). */
export function getFeedPostsListRoutePattern(): RegExp {
	const apiOrigin = escapeRegExp(getMockBackendUrl().replace(/\/$/, ""))
	return new RegExp(String.raw`^${apiOrigin}/posts(?:\?.*)?$`)
}

export function getSavedPostsRoutePattern(): RegExp {
	const apiOrigin = escapeRegExp(getMockBackendUrl().replace(/\/$/, ""))
	return new RegExp(String.raw`^${apiOrigin}/posts/saved(?:\?.*)?$`)
}

export async function routeFeedPostsList(
	page: Page,
	handler: (route: Route) => Promise<void>,
) {
	await page.route(getFeedPostsListRoutePattern(), handler)
}

export async function mockPostsApi(
	page: Page,
	posts: Array<Record<string, unknown>>,
	options: { postsTotal?: number } = {},
) {
	const { postsTotal } = options

	await routeFeedPostsList(page, async (route) => {
		const url = new URL(route.request().url())

		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: feedPageBody(posts, url, postsTotal),
		})
	})
}

/** Мок профиля с мутабельным списком постов: DELETE /posts/:id удаляет пост из ответов GET. */
export async function mockMutableProfilePostsApi(
	page: Page,
	initialPosts: Array<Record<string, unknown>>,
) {
	const livePosts = [...initialPosts]

	await page.route("**/users/me/posts**", async (route) => {
		if (route.request().method() === "GET") {
			const url = new URL(route.request().url())
			const filtered = applyServerListFilters(livePosts, url, { dateField: "published" })
			const total = filtered.length
			const items = sliceByPagination(filtered, url)

			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: paginatedResponse(items, total),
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
				body: paginatedResponse([], 0),
			})
			return
		}

		await route.continue()
	})

	await page.route(/\/posts\/[^/]+$/, async (route) => {
		if (route.request().method() !== "DELETE") {
			await route.continue()
			return
		}

		const url = new URL(route.request().url())
		const id = url.pathname.split("/").pop()
		const index = livePosts.findIndex((post) => String(post.id) === id)
		if (index === -1) {
			await route.continue()
			return
		}

		livePosts.splice(index, 1)
		await route.fulfill({ status: 204, body: "" })
	})
}

export async function mockProfilePostsApi(
	page: Page,
	options: {
		posts?: Array<Record<string, unknown>>
		drafts?: Array<Record<string, unknown>>
		postsTotal?: number
		draftsTotal?: number
	} = {},
) {
	const { posts = [], drafts = [], postsTotal, draftsTotal } = options

	await page.route("**/users/me/posts**", async (route) => {
		if (route.request().method() === "GET") {
			const url = new URL(route.request().url())
			const filtered = applyServerListFilters(posts, url, { dateField: "published" })
			const total = postsTotal ?? filtered.length
			const items = sliceByPagination(filtered, url)

			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: paginatedResponse(items, total),
			})
			return
		}

		await route.continue()
	})

	await page.route("**/users/me/drafts**", async (route) => {
		if (route.request().method() === "GET") {
			const url = new URL(route.request().url())
			const filtered = applyServerListFilters(drafts, url, { dateField: "updated" })
			const total = draftsTotal ?? filtered.length
			const items = sliceByPagination(filtered, url)

			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: paginatedResponse(items, total),
			})
			return
		}

		await route.continue()
	})
}

export async function mockCurrentUser(page: Page, user: Record<string, unknown>) {
	await page.route("**/users/me", async (route) => {
		const url = new URL(route.request().url())
		if (!isExactUsersMePath(url.pathname)) {
			await route.continue()
			return
		}

		const method = route.request().method()
		if (method === "GET" || method === "PUT") {
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify(user),
			})
			return
		}

		await route.continue()
	})
}

/**
 * Мокает залогиненную сессию для e2e.
 *
 * Реальная авторизация в этих тестах всё равно обеспечивается перехватом
 * GET /users/me через mockCurrentUser() — Playwright возвращает фикстуру
 * независимо от того, что реально лежит в cookie. Cookie здесь нужен
 * только для реалистичности (на случай если где-то в коде проверяется
 * document.cookie) и чтобы тест не полагался на localStorage, которого
 * в новой cookie-only модели сессии больше нет.
 */
export async function setAuthToken(page: Page) {
	await page.context().addCookies([
		{
			name: "access_token",
			value: "e2e-session",
			url: getDevServerUrl(),
			httpOnly: true,
			sameSite: "Lax",
		},
	])
}

export function waitForUsersMeGet(page: Page) {
	return page.waitForResponse((res) => {
		if (res.request().method() !== "GET") {
			return false
		}
		return isExactUsersMePath(new URL(res.url()).pathname)
	})
}

export function waitForSavedPostsGet(page: Page) {
	return page.waitForResponse((res) => {
		if (res.request().method() !== "GET") {
			return false
		}
		return getSavedPostsRoutePattern().test(res.url())
	})
}

export function waitForFeedPostsGet(page: Page) {
	return page.waitForResponse((res) => {
		if (res.request().method() !== "GET") {
			return false
		}
		return getFeedPostsListRoutePattern().test(res.url())
	})
}

export function waitForProfilePostsGet(page: Page) {
	return page.waitForResponse((res) => {
		if (res.request().method() !== "GET") {
			return false
		}
		return new URL(res.url()).pathname.includes("/users/me/posts")
	})
}

/** Моки ленты должны быть зарегистрированы до вызова. */
export async function gotoFeed(page: Page, url = "/") {
	await Promise.all([
		waitForFeedPostsGet(page),
		page.goto(url, { waitUntil: "domcontentloaded" }),
	])
}

/** Моки профиля и users/me — до вызова. */
export async function gotoSettings(page: Page) {
	const usersMe = waitForUsersMeGet(page)
	await page.goto("/settings", { waitUntil: "domcontentloaded" })
	await usersMe
	await expect(page.getByRole("button", { name: "Change Password" })).toBeVisible({ timeout: 20_000 })
}

/** Моки профиля и users/me — до вызова. */
export async function gotoProfile(page: Page) {
	const usersMe = waitForUsersMeGet(page)
	const profilePosts = waitForProfilePostsGet(page)
	await page.goto("/profile", { waitUntil: "domcontentloaded" })
	await Promise.all([usersMe, profilePosts])
	await expect(page.getByRole("button", { name: "My posts" })).toBeVisible({ timeout: 20000 })
}

/** Моки saved + users/me — до вызова. */
export async function gotoSaved(page: Page) {
	const usersMe = waitForUsersMeGet(page)
	const savedPosts = waitForSavedPostsGet(page)
	await page.goto("/saved", { waitUntil: "domcontentloaded" })
	await Promise.all([usersMe, savedPosts])
}

export async function fillPostsSearch(page: Page, query: string) {
	const input = page.locator('input[name="filter-posts"]')
	await input.fill(query)
	await page.waitForTimeout(450)
}

export async function togglePostsPopular(page: Page, checked = true) {
	const button = page.getByRole("button", { name: "Popular" })
	const isPressed = await button.getAttribute("aria-pressed") === "true"
	if (checked !== isPressed) {
		await button.click()
	}
	await expect(button).toHaveAttribute("aria-pressed", checked ? "true" : "false")
}

/**
 * Установить дату "From" в фильтрах с использованием react-datepicker.
 * @param page - страница Playwright
 * @param date - строка в формате YYYY-MM-DD
 */
export async function setPostsPublishedFrom(page: Page, date: string): Promise<void> {
	const [year, month, day] = date.split("-")
	const input = page.locator(".post-filter-date-field input").first()
	await input.click()
	await page.waitForSelector(".react-datepicker", { state: "visible", timeout: 5000 })

	// Вводим дату вручную через fill, так как календарь может быть на другом месяце
	await input.fill(`${month}/${day}/${year}`)
	await input.press("Enter")
	await page.waitForTimeout(300)
}

/**
 * Установить дату "To" в фильтрах с использованием react-datepicker.
 * @param page - страница Playwright
 * @param date - строка в формате YYYY-MM-DD
 */
export async function setPostsPublishedTo(page: Page, date: string): Promise<void> {
	const [year, month, day] = date.split("-")
	const input = page.locator(".post-filter-date-field input").nth(1)
	await input.click()
	await page.waitForSelector(".react-datepicker", { state: "visible", timeout: 5000 })

	await input.fill(`${month}/${day}/${year}`)
	await input.press("Enter")
	await page.waitForTimeout(300)
}

export async function selectPostsSortField(page: Page, fieldLabel: string) {
	await page.getByRole("button", { name: "Sort by field" }).click()
	await page.getByRole("button", { name: fieldLabel, exact: true }).click()
}

export async function togglePostsSortDirection(page: Page) {
	await page.getByRole("button", { name: /Sort (ascending|descending)/ }).click()
}

/** @deprecated Use selectPostsSortField for desktop field dropdown. */
export async function selectPostsSort(page: Page, sortLabel: string) {
	await page.getByRole("button", { name: "Sort by field" }).click()
	await page.getByRole("button", { name: sortLabel, exact: true }).click()
}

export function waitForFeedPostsGetMatching(
	page: Page,
	predicate: (url: URL) => boolean,
	timeout: number = 60000,
) {
	return page.waitForResponse(
		(res) => {
			if (res.request().method() !== "GET") {
				return false
			}
			if (!getFeedPostsListRoutePattern().test(res.url())) {
				return false
			}
			return predicate(new URL(res.url()))
		},
		{ timeout },
	)
}