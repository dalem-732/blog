import type { Page } from "@playwright/test"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const { getMockBackendUrl } = require("../../../scripts/e2e-env.cjs")

function escapeRegExp(value: string) {
	return value.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)
}

/** API GET /posts/:id на mock-backend; не перехватывает document navigation на /posts/:id в SPA. */
function getPostByIdRoutePattern(postId: string): RegExp {
	const apiOrigin = escapeRegExp(getMockBackendUrl().replace(/\/$/, ""))
	const escapedId = escapeRegExp(postId)
	return new RegExp(String.raw`^${apiOrigin}/posts/${escapedId}$`)
}

export const MOCK_POST_AUTHOR = {
	id: "00000000-0000-0000-0000-0000000000b2",
	email: "user-b@example.com",
	username: "user-b",
	role: "user",
}

export const E2E_POST_ID = "e2e-post-page-id"
export const E2E_MISSING_POST_ID = "00000000-0000-0000-0000-000000000000"

export const E2E_FEED_POST = {
	id: E2E_POST_ID,
	title: "Feed card opens post page",
	preview: "Short preview for navigation e2e",
	published_at: "2026-04-22T16:34:06.388242Z",
	author_username: MOCK_POST_AUTHOR.username,
	author_id: MOCK_POST_AUTHOR.id,
	author_avatar: "https://placehold.co/40x40",
	comments_count: 3,
	image_urls: [] as string[],
	likes_count: 0,
	is_liked: false,
	is_saved: false,
}

export function buildFullPost(overrides: Record<string, unknown> = {}) {
	return {
		...E2E_FEED_POST,
		content: "Full post body text for e2e post page test.",
		image_urls: [] as string[],
		is_published: true,
		updated_at: "2026-01-01T00:00:00.000Z",
		...overrides,
	}
}

export async function mockPostByIdGet(
	page: Page,
	postId: string,
	post: Record<string, unknown>,
) {
	await page.route(getPostByIdRoutePattern(postId), async (route) => {
		if (route.request().method() !== "GET") {
			await route.continue()
			return
		}

		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify(post),
		})
	})
}

/** GET + DELETE на один post id — один handler; не добавлять отдельный wildcard-route с continue(). */
export async function mockPostByIdGetAndDelete(
	page: Page,
	postId: string,
	post: Record<string, unknown>,
) {
	await page.route(getPostByIdRoutePattern(postId), async (route) => {
		const method = route.request().method()
		if (method === "GET") {
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: JSON.stringify(post),
			})
			return
		}
		if (method === "DELETE") {
			await route.fulfill({ status: 204, body: "" })
			return
		}

		await route.continue()
	})
}

export type PostLikeMockState = {
	likedIds: Set<string>
	likesCount: number
}

export async function mockPostLikeMutations(page: Page, state: PostLikeMockState) {
	await page.route(/\/posts\/([^/]+)\/like$/, async (route) => {
		const request = route.request()
		const likeMatch = /\/posts\/([^/]+)\/like$/.exec(new URL(request.url()).pathname)
		if (!likeMatch) {
			await route.continue()
			return
		}

		const postId = likeMatch[1]
		if (request.method() === "POST") {
			state.likedIds.add(postId)
			state.likesCount += 1
			await route.fulfill({
				status: 201,
				contentType: "application/json",
				body: JSON.stringify({
					post_id: postId,
					user_id: "e2e-user",
					created_at: "2026-06-13T12:00:00Z",
				}),
			})
			return
		}

		if (request.method() === "DELETE") {
			state.likedIds.delete(postId)
			state.likesCount = Math.max(0, state.likesCount - 1)
			await route.fulfill({ status: 204, body: "" })
			return
		}

		await route.continue()
	})
}

export async function mockPostByIdError(
	page: Page,
	postId: string,
	status: number,
	detail: string,
) {
	await page.route(getPostByIdRoutePattern(postId), async (route) => {
		if (route.request().method() !== "GET") {
			await route.continue()
			return
		}

		await route.fulfill({
			status,
			contentType: "application/json",
			body: JSON.stringify({ detail }),
		})
	})
}

export function waitForGetPostById(page: Page, postId: string, options: { status?: number } = {}) {
	return page.waitForResponse((res) => {
		if (res.request().method() !== "GET") {
			return false
		}
		if (!getPostByIdRoutePattern(postId).test(res.url())) {
			return false
		}
		if (options.status !== undefined && res.status() !== options.status) {
			return false
		}
		return true
	})
}
