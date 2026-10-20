import { test, expect } from "@playwright/test"
import { MOCK_AUTH_USER } from "./helpers/auth-modal"
import { feedPageBody, routeFeedPostsList } from "./helpers/posts-list"
import {
	fillPostForm,
	gotoNewPost,
	setPostEditorContent,
	setupAuthenticatedPostEditor,
} from "./helpers/post-form"

const LONG_POST_CONTENT
	= `${"Здесь я сейчас напишу много символов, например, больше 270, ".repeat(12)}конец текста.`

test.describe("Long post content", () => {
	test.beforeEach(async ({ page }) => {
		await setupAuthenticatedPostEditor(page)
	})

	test("create post sends full editor content in POST body", async ({ page }) => {
		const newTitle = "Long post content e2e"
		const createdPost = {
			id: "00000000-0000-0000-0000-0000000000l1",
			title: newTitle,
			preview: LONG_POST_CONTENT.slice(0, 80),
			published_at: "2026-07-04T12:00:00.000Z",
			author_username: MOCK_AUTH_USER.username,
			author_id: MOCK_AUTH_USER.id,
			author_avatar: "",
			comments_count: 0,
			image_urls: [] as string[],
		}

		let feedPosts: typeof createdPost[] = []

		await routeFeedPostsList(page, async (route) => {
			const url = new URL(route.request().url())
			await route.fulfill({
				status: 200,
				contentType: "application/json",
				body: feedPageBody(feedPosts, url),
			})
		})

		await page.route("**/posts", async (route) => {
			const request = route.request()
			const url = new URL(request.url())

			if (request.method() === "POST" && url.pathname.endsWith("/posts")) {
				const body = request.postDataJSON() as { content?: string; title?: string }
				expect(body.title).toBe(newTitle)
				expect(body.content?.length).toBeGreaterThanOrEqual(700)
				expect(body.content).toContain("конец текста.")

				feedPosts = [createdPost]
				await route.fulfill({
					status: 201,
					contentType: "application/json",
					body: JSON.stringify(createdPost),
				})
				return
			}

			await route.continue()
		})

		await gotoNewPost(page)
		await page.getByPlaceholder("Enter post title").fill(newTitle)
		await setPostEditorContent(page, LONG_POST_CONTENT)

		const [response] = await Promise.all([
			page.waitForResponse((res) => res.url().includes("/posts") && res.request().method() === "POST"),
			page.getByRole("button", { name: "Post Now" }).first().click(),
		])

		expect(response.ok()).toBeTruthy()
		await expect(page).toHaveURL(/\/$/, { timeout: 20000 })
	})

	test("edit post sends full editor content in PUT body", async ({ page }) => {
		const postId = "00000000-0000-0000-0000-0000000000l2"
		const originalTitle = "Long post edit e2e"
		const updatedTitle = "Long post edit e2e updated"
		const postFull = {
			id: postId,
			title: originalTitle,
			content: "Original content with enough length for validation in edit form.",
			preview: "Original preview",
			author_id: MOCK_AUTH_USER.id,
			author_username: MOCK_AUTH_USER.username,
			author_avatar: "",
			published_at: "2026-07-04T12:00:00.000Z",
			comments_count: 0,
			image_urls: [] as string[],
			is_published: true,
			updated_at: "2026-07-04T12:00:00.000Z",
		}

		await page.route(`**/posts/${postId}`, async (route) => {
			const request = route.request()

			if (request.method() === "PUT") {
				const body = request.postDataJSON() as { content?: string; title?: string }
				expect(body.title).toBe(updatedTitle)
				expect(body.content?.length).toBeGreaterThanOrEqual(700)
				expect(body.content).toContain("конец текста.")

				await route.fulfill({
					status: 200,
					contentType: "application/json",
					body: JSON.stringify({ ...postFull, title: updatedTitle, content: body.content }),
				})
				return
			}

			if (request.method() === "GET") {
				await route.fulfill({
					status: 200,
					contentType: "application/json",
					body: JSON.stringify(postFull),
				})
				return
			}

			await route.continue()
		})

		await page.goto(`/edit-post/${postId}`)
		await fillPostForm(page, updatedTitle, LONG_POST_CONTENT)

		const [response] = await Promise.all([
			page.waitForResponse(
				(res) => res.url().includes(`/posts/${postId}`) && res.request().method() === "PUT",
			),
			page.getByRole("button", { name: "Post Now" }).first().click(),
		])

		expect(response.ok()).toBeTruthy()
		await expect(page).toHaveURL(/\/profile$/, { timeout: 20000 })
	})
})
