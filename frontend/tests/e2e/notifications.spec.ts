import { test, expect, type Page, type Locator } from "@playwright/test"
import { waitForGuestHeader, clickHeaderSignIn, mockLoginSuccess } from "./helpers/auth-modal"
import {
	EMPTY_FEED_PAGE_BODY,
	getSavedPostsRoutePattern,
	routeFeedPostsList,
	waitForFeedPostsGet,
	waitForSavedPostsGet,
} from "./helpers/posts-list"
import { buildFullPost, E2E_POST_ID, mockPostByIdGet } from "./helpers/post-page"

const mockUser = {
	id: "00000000-0000-0000-0000-000000000001",
	email: "user@example.com",
	username: "e2e-user",
	role: "user",
}

async function clickWithTimeout(locator: Locator) {
	await locator.first().waitFor({ state: "visible", timeout: 20000 })
	await locator.first().click({ timeout: 20000 })
}

async function mockCommonApi(page: Page) {
	// Cookie-модель: /users/me отдаёт 401 до логина и 200 после успешного
	// POST /auth/login (см. mockLoginSuccess). Раньше /users/me сразу
	// мокался на 200 — bootstrapSession считал пользователя залогиненным,
	// гостевой header не появлялся и beforeEach падал.
	await mockLoginSuccess(page, mockUser)

	await routeFeedPostsList(page, async (route) => {
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: EMPTY_FEED_PAGE_BODY,
		})
	})

	await page.route(getSavedPostsRoutePattern(), async (route) => {
		if (route.request().method() !== "GET") {
			await route.continue()
			return
		}
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({ items: [], total: 0 }),
		})
	})
}

async function authorizeLikeAuthSpec(page: Page) {
	// /auth/login и /users/me уже замоканы в mockCommonApi (до логина 401,
	// после — 200), свой route на /auth/login здесь не нужен: он перехватил бы
	// запрос раньше stateful-мока и сессия не «включилась» бы.

	const notifications = notificationsButton(page)

	if (await notifications.isVisible().catch(() => false)) {
		return
	}

	await waitForGuestHeader(page)
	await clickHeaderSignIn(page)

	const modal = page.getByTestId("auth-modal").first()
	await modal.waitFor({ state: "visible", timeout: 60000 })
	await modal.locator('input[name="email"]').fill("user@example.com")
	await modal.locator('input[name="password"]').fill("Abcdefghijk1!")

	await Promise.all([
		modal.getByTestId("sign-in-btn").first().click({ force: true }),
		expect(page.getByTestId("auth-modal")).toHaveCount(0, { timeout: 60000 }),
	])

	await expect(notifications).toHaveCount(1, { timeout: 30000 })
}

function notificationsButton(page: Page) {
	return page.locator(
		'[data-testid="header-notifications-btn"]:visible, '
		+ '[data-testid="header-notifications-btn-mobile"]:visible',
	)
}

function profileButton(page: Page) {
	return page.locator('[data-testid="header-profile-btn"]:visible, [data-testid="header-profile-btn-mobile"]:visible')
}

function profileDropdown(page: Page) {
	return page.locator("div.absolute.right-0.mt-2.w-48")
}

const NOTIFICATION_ID = "550e8400-e29b-41d4-a716-446655440000"

async function routeInbox(
	page: Page,
	body: {
		items: Array<{
			id: string
			title: string
			body: string | null
			created_at: string
			is_read: boolean
			url: string
		}>
		unread_count: number
		total: number
	},
) {
	await page.route(/\/notifications\/inbox(\?.*)?$/, async (route) => {
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify(body),
		})
	})
}

async function waitForInboxGet(page: Page) {
	return page.waitForResponse(/\/notifications\/inbox(\?.*)?$/, { timeout: 15000 })
}

test.beforeEach(async ({ page }) => {
	await mockCommonApi(page)
	await page.routeWebSocket(/\/notifications\/stream(\?.*)?$/, () => {})
	await Promise.all([
		waitForFeedPostsGet(page),
		page.goto("/", { waitUntil: "domcontentloaded" }),
	])
	await waitForGuestHeader(page)
})

test("Notifications smoke: authorized user can open panel", async ({ page }) => {
	await page.route(/\/notifications\/inbox(\?.*)?$/, async (route) => {
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({
				items: [
					{
						id: "notif-1",
						title: "Test notification",
						body: "Test body",
						created_at: new Date().toISOString(),
						is_read: false,
						url: "/posts/test",
					},
				],
				unread_count: 1,
				total: 1,
			}),
		})
	})

	await authorizeLikeAuthSpec(page)
	await expect(page.locator("header")).toBeVisible()

	await expect.soft(page.getByTestId("header-signin-btn")).toHaveCount(0)

	const profileCount = await profileButton(page).count()
	expect.soft(profileCount, `profile button count = ${profileCount}`).toBe(1)

	const notificationsCount = await notificationsButton(page).count()
	expect.soft(notificationsCount, `notifications button count = ${notificationsCount}`).toBe(1)

	await expect(notificationsButton(page)).toHaveCount(1, { timeout: 20000 })

	await Promise.all([
		page.waitForResponse(/\/notifications\/inbox(\?.*)?$/, { timeout: 15000 }),
		clickWithTimeout(notificationsButton(page)),
	])

	await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible({ timeout: 10000 })
	await expect(page.getByText("Test notification")).toBeVisible({ timeout: 5000 })
	await expect(page.getByText("Test body")).toBeVisible()
})

test("Notifications desktop toggle: second click closes panel", async ({ page }) => {
	await page.route(/\/notifications\/inbox(\?.*)?$/, async (route) => {
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({ items: [], unread_count: 0, total: 0 }),
		})
	})

	await authorizeLikeAuthSpec(page)
	await expect(notificationsButton(page)).toHaveCount(1, { timeout: 20000 })

	await clickWithTimeout(notificationsButton(page))
	await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible({ timeout: 10000 })
	await expect(page.getByText("No notifications yet")).toBeVisible({ timeout: 5000 })

	await clickWithTimeout(notificationsButton(page))
	await expect(page.getByRole("heading", { name: "Notifications" })).toHaveCount(0)
})

test("Notifications desktop: panel and profile dropdown are mutually exclusive", async ({ page }) => {
	await page.route(/\/notifications\/inbox(\?.*)?$/, async (route) => {
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({ items: [], unread_count: 0, total: 0 }),
		})
	})

	await authorizeLikeAuthSpec(page)
	await expect(notificationsButton(page)).toHaveCount(1, { timeout: 20000 })
	await expect(profileButton(page)).toHaveCount(1, { timeout: 20000 })

	await clickWithTimeout(notificationsButton(page))
	await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible({ timeout: 10000 })
	await expect(page.getByText("No notifications yet")).toBeVisible({ timeout: 5000 })

	await clickWithTimeout(profileButton(page))
	await expect(page.getByTestId("header-dropdown-profile-btn")).toBeVisible()
	await expect(page.getByRole("heading", { name: "Notifications" })).toHaveCount(0)

	await clickWithTimeout(notificationsButton(page))
	await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible({ timeout: 10000 })
	await expect(page.getByText("No notifications yet")).toBeVisible({ timeout: 5000 })
	await expect(page.getByTestId("header-dropdown-profile-btn")).toHaveCount(0)
})

test("Notifications desktop: panel content is rendered", async ({ page }) => {
	await page.route(/\/notifications\/inbox(\?.*)?$/, async (route) => {
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({
				items: [
					{
						id: "notif-1",
						title: "Test notification 1",
						body: "Body 1",
						created_at: new Date().toISOString(),
						is_read: false,
						url: "/posts/1",
					},
					{
						id: "notif-2",
						title: "Test notification 2",
						body: "Body 2",
						created_at: new Date().toISOString(),
						is_read: true,
						url: "/posts/2",
					},
				],
				unread_count: 1,
				total: 2,
			}),
		})
	})

	await authorizeLikeAuthSpec(page)
	await expect(notificationsButton(page)).toHaveCount(1, { timeout: 20000 })

	await clickWithTimeout(notificationsButton(page))
	await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible({ timeout: 10000 })

	await expect(page.getByText("Test notification 1")).toBeVisible()
	await expect(page.getByText("Body 1")).toBeVisible()
	await expect(page.getByText("Test notification 2")).toBeVisible()
	await expect(page.getByText("Body 2")).toBeVisible()
	await expect(page.getByRole("button", { name: "Mark all as read" })).toBeVisible()
})

test("Notifications desktop: panel works after route change", async ({ page }) => {
	await page.route(/\/notifications\/inbox(\?.*)?$/, async (route) => {
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({
				items: [
					{
						id: "notif-1",
						title: "Test notification",
						body: "Test body",
						created_at: new Date().toISOString(),
						is_read: false,
						url: "/posts/test",
					},
				],
				unread_count: 1,
				total: 1,
			}),
		})
	})

	await authorizeLikeAuthSpec(page)
	await expect(notificationsButton(page)).toHaveCount(1, { timeout: 20_000 })

	await clickWithTimeout(notificationsButton(page))
	await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible({ timeout: 10000 })
	await expect(page.getByText("Test notification")).toBeVisible()

	await Promise.all([
		waitForSavedPostsGet(page),
		page.goto("/saved", { timeout: 60000, waitUntil: "domcontentloaded" }),
	])
	await page.waitForURL("**/saved", { timeout: 60000 })
	await expect(page.getByText("Saved Posts", { exact: true })).toBeVisible({ timeout: 40000 })
	await expect(notificationsButton(page)).toHaveCount(1, { timeout: 20000 })

	await clickWithTimeout(notificationsButton(page))
	await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible({ timeout: 10000 })
	await expect(page.getByText("Test notification")).toBeVisible()
})

test("Notifications desktop: profile actions available after notifications interaction", async ({ page }) => {
	await page.route(/\/notifications\/inbox(\?.*)?$/, async (route) => {
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({ items: [], unread_count: 0, total: 0 }),
		})
	})

	await authorizeLikeAuthSpec(page)
	await expect(notificationsButton(page)).toHaveCount(1, { timeout: 20000 })
	await expect(profileButton(page)).toHaveCount(1, { timeout: 20000 })

	await clickWithTimeout(notificationsButton(page))
	await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible({ timeout: 10000 })
	await expect(page.getByText("No notifications yet")).toBeVisible()

	await clickWithTimeout(profileButton(page))
	await expect(profileDropdown(page).getByRole("button", { name: "Profile" })).toBeVisible()
	await expect(profileDropdown(page).getByRole("button", { name: "Sign out" })).toBeVisible()
})

test("Notifications guest: bell button is hidden", async ({ page }) => {
	await expect(page.getByTestId("header-signin-btn")).toHaveCount(1, { timeout: 20000 })
	await expect(page.getByTestId("header-signin-btn-mobile")).toHaveCount(1, { timeout: 20000 })
	await expect(notificationsButton(page)).toHaveCount(0)
})

test("Notifications desktop: outside click closes panel and profile dropdown", async ({ page }) => {
	await page.route(/\/notifications\/inbox(\?.*)?$/, async (route) => {
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({ items: [], unread_count: 0, total: 0 }),
		})
	})

	await authorizeLikeAuthSpec(page)
	await expect(notificationsButton(page)).toHaveCount(1, { timeout: 20000 })
	await expect(profileButton(page)).toHaveCount(1, { timeout: 20000 })

	await clickWithTimeout(notificationsButton(page))
	await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible({ timeout: 10000 })
	await expect(page.getByText("No notifications yet")).toBeVisible()

	await page.locator("main").click({ position: { x: 10, y: 10 } })
	await expect(page.getByRole("heading", { name: "Notifications" })).toHaveCount(0)

	await clickWithTimeout(profileButton(page))
	await expect(page.getByTestId("header-dropdown-profile-btn")).toBeVisible()
	await page.locator("main").click({ position: { x: 10, y: 10 } })
	await expect(page.getByTestId("header-dropdown-profile-btn")).toHaveCount(0)
})

test.describe("Notifications mobile header", () => {
	test.use({ viewport: { width: 390, height: 844 } })

	test("toggle: second click closes panel", async ({ page }) => {
		await page.route(/\/notifications\/inbox(\?.*)?$/, async (route) => {
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify({ items: [], unread_count: 0, total: 0 }),
			})
		})

		await authorizeLikeAuthSpec(page)
		await expect(notificationsButton(page)).toHaveCount(1, { timeout: 20000 })

		await clickWithTimeout(notificationsButton(page))
		await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible({ timeout: 10000 })
		await expect(page.getByText("No notifications yet")).toBeVisible()

		await clickWithTimeout(notificationsButton(page))
		await expect(page.getByRole("heading", { name: "Notifications" })).toHaveCount(0)
	})

	test("panel and profile dropdown are mutually exclusive", async ({ page }) => {
		await page.route(/\/notifications\/inbox(\?.*)?$/, async (route) => {
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify({ items: [], unread_count: 0, total: 0 }),
			})
		})

		await authorizeLikeAuthSpec(page)
		await expect(notificationsButton(page)).toHaveCount(1, { timeout: 20000 })
		await expect(profileButton(page)).toHaveCount(1, { timeout: 20000 })

		await clickWithTimeout(notificationsButton(page))
		await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible({ timeout: 10000 })
		await expect(page.getByText("No notifications yet")).toBeVisible()

		await clickWithTimeout(profileButton(page))
		await expect(page.getByTestId("header-dropdown-profile-btn")).toBeVisible()
		await expect(page.getByRole("heading", { name: "Notifications" })).toHaveCount(0)
	})

	test("burger click closes opened notifications panel", async ({ page }) => {
		await page.route(/\/notifications\/inbox(\?.*)?$/, async (route) => {
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify({ items: [], unread_count: 0, total: 0 }),
			})
		})

		await authorizeLikeAuthSpec(page)
		await expect(notificationsButton(page)).toHaveCount(1, { timeout: 20000 })

		await clickWithTimeout(notificationsButton(page))
		await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible({ timeout: 10000 })
		await expect(page.getByText("No notifications yet")).toBeVisible()

		await page.locator('button[title="Toggle menu"]:visible').click()
		await expect(page.getByRole("heading", { name: "Notifications" })).toHaveCount(0)
	})
})

test("Notifications desktop: empty state", async ({ page }) => {
	await page.route(/\/notifications\/inbox(\?.*)?$/, async (route) => {
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({ items: [], unread_count: 0, total: 0 }),
		})
	})

	await authorizeLikeAuthSpec(page)
	await expect(notificationsButton(page)).toHaveCount(1, { timeout: 20000 })

	await clickWithTimeout(notificationsButton(page))
	await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible({ timeout: 10000 })
	await expect(page.getByText("No notifications yet")).toBeVisible()
})

test("Notifications desktop: error state", async ({ page }) => {
	await page.route(/\/notifications\/inbox(\?.*)?$/, async (route) => {
		await route.fulfill({
			status: 500,
			contentType: "application/json",
			body: JSON.stringify({ detail: "Server error" }),
		})
	})

	await authorizeLikeAuthSpec(page)
	await expect(notificationsButton(page)).toHaveCount(1, { timeout: 20000 })

	await clickWithTimeout(notificationsButton(page))
	await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible({ timeout: 10000 })
	await expect(page.getByText("Could not load notifications. Try again.")).toBeVisible()

	const notificationsPanel = page.getByRole("heading", { name: "Notifications" }).locator("..")
	await expect(notificationsPanel.getByRole("button", { name: "Try again" })).toBeVisible()
})

test("Notifications desktop: mark all as read", async ({ page }) => {
	let unreadCount = 2
	await page.route(/\/notifications\/inbox(\?.*)?$/, async (route) => {
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({
				items: [
					{
						id: "notif-1",
						title: "Test 1",
						body: "Body 1",
						created_at: new Date().toISOString(),
						is_read: false,
						url: "/posts/1",
					},
					{
						id: "notif-2",
						title: "Test 2",
						body: "Body 2",
						created_at: new Date().toISOString(),
						is_read: false,
						url: "/posts/2",
					},
				],
				unread_count: unreadCount,
				total: 2,
			}),
		})
	})

	await page.route("**/notifications/mark-all-read", async (route) => {
		unreadCount = 0
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({ updated_count: 2, unread_count: 0 }),
		})
	})

	await authorizeLikeAuthSpec(page)
	await expect(notificationsButton(page)).toHaveCount(1, { timeout: 20000 })

	await clickWithTimeout(notificationsButton(page))
	await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible({ timeout: 10000 })
	await expect(page.getByRole("button", { name: "Mark all as read" })).toBeVisible()

	await Promise.all([
		page.waitForResponse("**/notifications/mark-all-read", { timeout: 15000 }),
		page.getByRole("button", { name: "Mark all as read" }).click(),
	])

	await expect(page.getByRole("button", { name: "Mark all as read" })).toHaveCount(0)
	await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible()
})

test("Notifications desktop: unread badge on bell after inbox load", async ({ page }) => {
	await routeInbox(page, {
		items: [
			{
				id: NOTIFICATION_ID,
				title: "Unread notification",
				body: "Badge body",
				created_at: new Date().toISOString(),
				is_read: false,
				url: `/posts/${E2E_POST_ID}`,
			},
		],
		unread_count: 3,
		total: 3,
	})

	await Promise.all([
		waitForInboxGet(page),
		authorizeLikeAuthSpec(page),
	])

	await expect(page.getByTestId("header-notifications-badge")).toHaveText("3")
})

test("Notifications desktop: live badge updates on WebSocket notification.created without click", async ({ page }) => {
	let pushNotification: (() => void) | undefined
	let resolveWsConnected: (() => void) | undefined
	const wsConnected = new Promise<void>((resolve) => {
		resolveWsConnected = resolve
	})

	await routeInbox(page, {
		items: [],
		unread_count: 0,
		total: 0,
	})

	await page.routeWebSocket(/\/notifications\/stream(\?.*)?$/, (ws) => {
		resolveWsConnected?.()
		pushNotification = () => {
			ws.send(JSON.stringify({
				type: "notification.created",
				notification: {
					id: NOTIFICATION_ID,
					title: "New comment on your post",
					body: "alex commented on your post.",
					created_at: new Date().toISOString(),
					is_read: false,
					url: `/posts/${E2E_POST_ID}`,
					event_type: "comment_on_post",
				},
				unread_count: 1,
			}))
		}
	})

	await authorizeLikeAuthSpec(page)
	await wsConnected
	await expect(page.getByTestId("header-notifications-badge")).toHaveCount(0)

	pushNotification?.()
	await expect(page.getByTestId("header-notifications-badge")).toHaveText("1", { timeout: 3000 })
})

test("Notifications desktop: unread badge shows 99+ when count exceeds 99", async ({ page }) => {
	await routeInbox(page, {
		items: [],
		unread_count: 120,
		total: 120,
	})

	await Promise.all([
		waitForInboxGet(page),
		authorizeLikeAuthSpec(page),
	])

	await expect(page.getByTestId("header-notifications-badge")).toHaveText("99+")
})

test("Notifications desktop: click item closes panel and navigates to post", async ({ page }) => {
	const post = buildFullPost()
	const createdAt = new Date().toISOString()
	let unreadCount = 1

	await page.route(/\/notifications\/inbox(\?.*)?$/, async (route) => {
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({
				items: [
					{
						id: NOTIFICATION_ID,
						title: "New comment on your post",
						body: "alex left a comment.",
						created_at: createdAt,
						is_read: unreadCount === 0,
						url: `/posts/${E2E_POST_ID}`,
					},
				],
				unread_count: unreadCount,
				total: 1,
			}),
		})
	})

	await page.route(`**/notifications/${NOTIFICATION_ID}/read`, async (route) => {
		unreadCount = 0
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({
				notification: {
					id: NOTIFICATION_ID,
					title: "New comment on your post",
					body: "alex left a comment.",
					created_at: createdAt,
					is_read: true,
					url: `/posts/${E2E_POST_ID}`,
				},
				unread_count: 0,
			}),
		})
	})

	await mockPostByIdGet(page, E2E_POST_ID, post)

	await authorizeLikeAuthSpec(page)
	await clickWithTimeout(notificationsButton(page))
	await expect(page.getByRole("region", { name: "Notifications panel" })).toBeVisible()

	await Promise.all([
		page.waitForResponse(`**/notifications/${NOTIFICATION_ID}/read`, { timeout: 15000 }),
		page.waitForURL(new RegExp(`/posts/${E2E_POST_ID}$`)),
		page.getByRole("link", { name: "New comment on your post, unread" }).click(),
	])

	await expect(page.getByRole("region", { name: "Notifications panel" })).toHaveCount(0)
	await expect(page.getByTestId("post-page")).toBeVisible()
	await expect(page.getByTestId("header-notifications-badge")).toHaveCount(0)
})

test("Notifications desktop: mark all as read error shows toast", async ({ page }) => {
	await routeInbox(page, {
		items: [
			{
				id: "notif-1",
				title: "Test 1",
				body: "Body 1",
				created_at: new Date().toISOString(),
				is_read: false,
				url: "/posts/1",
			},
		],
		unread_count: 1,
		total: 1,
	})

	await page.route("**/notifications/mark-all-read", async (route) => {
		await route.fulfill({
			status: 500,
			contentType: "application/json",
			body: JSON.stringify({ detail: "Server error" }),
		})
	})

	await authorizeLikeAuthSpec(page)
	await clickWithTimeout(notificationsButton(page))
	await expect(page.getByRole("button", { name: "Mark all as read" })).toBeVisible()

	await Promise.all([
		page.waitForResponse("**/notifications/mark-all-read", { timeout: 15000 }),
		page.getByRole("button", { name: "Mark all as read" }).click(),
	])

	await expect(page.getByTestId("app-toast")).toHaveText("Failed to mark all as read.")
	await expect(page.getByRole("button", { name: "Mark all as read" })).toBeVisible()
})