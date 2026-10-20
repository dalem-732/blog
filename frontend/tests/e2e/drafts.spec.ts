// tests/e2e/drafts.spec.ts
import { test, expect } from "@playwright/test"
import {
	setAuthToken,
	mockCurrentUser,
	mockProfilePostsApi,
	gotoProfile,
	// ✅ feedPageBody удалён
} from "./helpers/posts-list"
import { MOCK_AUTH_USER } from "./helpers/auth-modal"
import { fillPostForm, gotoNewPost } from "./helpers/post-form"

const MOBILE_VIEWPORT = { width: 390, height: 844 }
const DESKTOP_VIEWPORT = { width: 1280, height: 800 }

const DRAFT_TITLE = "Mobile draft e2e"
const DRAFT_CONTENT = "This is a draft post content for e2e testing with at least 50 characters."

test.describe("Drafts flow", () => {
	test.beforeEach(async ({ page }) => {
		await setAuthToken(page)
		await mockCurrentUser(page, MOCK_AUTH_USER)
	})

	test.describe("Mobile Save Draft", () => {
		test.use({ viewport: MOBILE_VIEWPORT })

		test("Save Draft on mobile redirects to /profile?tab=drafts and shows draft", async ({ page }) => {
			let draftSaved = false
			await page.route("**/posts/draft", async (route) => {
				if (route.request().method() !== "POST") {
					await route.continue()
					return
				}
				draftSaved = true
				const body = route.request().postDataJSON() as { title: string; content: string }
				const newDraft = {
					id: "draft-mobile-001",
					title: body.title,
					content: body.content,
					preview: body.content.slice(0, 80),
					author_username: MOCK_AUTH_USER.username,
					author_id: MOCK_AUTH_USER.id,
					author_avatar: "",
					published_at: new Date().toISOString(),
					comments_count: 0,
					image_urls: [],
					is_published: false,
					updated_at: new Date().toISOString(),
				}
				await route.fulfill({
					status: 200,
					contentType: "application/json",
					body: JSON.stringify(newDraft),
				})
			})

			await mockProfilePostsApi(page, {
				drafts: [
					{
						id: "draft-mobile-001",
						title: DRAFT_TITLE,
						preview: DRAFT_CONTENT.slice(0, 80),
						author_username: MOCK_AUTH_USER.username,
						author_avatar: "",
						published_at: new Date().toISOString(),
						comments_count: 0,
						image_urls: [],
						likes_count: 0,
						is_liked: false,
						is_saved: false,
					},
				],
				draftsTotal: 1,
			})

			await gotoNewPost(page)
			await fillPostForm(page, DRAFT_TITLE, DRAFT_CONTENT)

			const saveDraftBtn = page.getByRole("button", { name: "Save Draft" })
			await expect(saveDraftBtn).toBeVisible()
			await saveDraftBtn.click()

			await expect(async () => {
				expect(draftSaved).toBe(true)
			}).toPass({ timeout: 10000 })

			await page.waitForURL(/\/profile\?tab=drafts$/, { timeout: 20000 })

			const draftCard = page.locator("article", { hasText: DRAFT_TITLE }).first()
			await expect(draftCard).toBeVisible({ timeout: 20000 })
		})
	})

	test.describe("Desktop Drafts actions", () => {
		test.use({ viewport: DESKTOP_VIEWPORT })

		test("Draft appears in Drafts tab and can be opened for editing", async ({ page }) => {
			const draft = {
				id: "draft-edit-001",
				title: "Draft to edit",
				preview: "Draft preview",
				author_username: MOCK_AUTH_USER.username,
				author_avatar: "",
				published_at: new Date().toISOString(),
				comments_count: 0,
				image_urls: [],
				likes_count: 0,
				is_liked: false,
				is_saved: false,
				is_published: false,
				content: "Draft content for editing",
				updated_at: new Date().toISOString(),
				author_id: MOCK_AUTH_USER.id,
			}

			await mockProfilePostsApi(page, { drafts: [draft], draftsTotal: 1 })

			await gotoProfile(page)
			await expect(page.getByRole("button", { name: "Drafts" })).toBeVisible()
			await page.getByRole("button", { name: "Drafts" }).click()
			await page.waitForURL(/\/profile\?tab=drafts$/)

			const card = page.locator("article", { hasText: draft.title }).first()
			await expect(card).toBeVisible()

			await card.getByRole("button", { name: "Edit" }).click()
			await expect(page).toHaveURL(new RegExp(`/edit-post/${draft.id}$`))
		})

		test("Delete draft via modal works without reload", async ({ page }) => {
			const draft = {
				id: "draft-delete-001",
				title: "Draft to delete",
				preview: "Draft preview",
				author_username: MOCK_AUTH_USER.username,
				author_avatar: "",
				published_at: new Date().toISOString(),
				comments_count: 0,
				image_urls: [],
				likes_count: 0,
				is_liked: false,
				is_saved: false,
				is_published: false,
				content: "Draft content for deletion",
				updated_at: new Date().toISOString(),
				author_id: MOCK_AUTH_USER.id,
			}

			await mockProfilePostsApi(page, { drafts: [draft], draftsTotal: 1 })

			await page.route(`**/posts/${draft.id}`, async (route) => {
				if (route.request().method() === "DELETE") {
					await route.fulfill({ status: 204, body: "" })
				} else {
					await route.continue()
				}
			})

			await gotoProfile(page)
			await page.getByRole("button", { name: "Drafts" }).click()
			await page.waitForURL(/\/profile\?tab=drafts$/)

			const card = page.locator("article", { hasText: draft.title }).first()
			await expect(card).toBeVisible()

			await card.getByRole("button", { name: "Delete" }).click()

			const modal = page.getByRole("dialog", { name: "Delete post confirmation" })
			await expect(modal).toBeVisible()

			const deleteResponse = page.waitForResponse(
				(res) => res.url().includes(`/posts/${draft.id}`) && res.request().method() === "DELETE",
			)
			await modal.getByRole("button", { name: "Delete" }).click()
			await deleteResponse

			await expect(modal).toHaveCount(0, { timeout: 10000 })
			await expect(page.locator("article", { hasText: draft.title })).toHaveCount(0)
			await expect(page).toHaveURL(/\/profile\?tab=drafts$/)
		})

		test("F5 on /profile?tab=drafts loads drafts", async ({ page }) => {
			const draft = {
				id: "draft-f5-001",
				title: "Draft for F5",
				preview: "Draft preview",
				author_username: MOCK_AUTH_USER.username,
				author_avatar: "",
				published_at: new Date().toISOString(),
				comments_count: 0,
				image_urls: [],
				likes_count: 0,
				is_liked: false,
				is_saved: false,
				is_published: false,
				content: "Draft content for F5 test",
				updated_at: new Date().toISOString(),
				author_id: MOCK_AUTH_USER.id,
			}

			await mockProfilePostsApi(page, { drafts: [draft], draftsTotal: 1 })

			await page.goto("/profile?tab=drafts")
			await page.waitForURL(/\/profile\?tab=drafts$/)
			await expect(page.locator("article", { hasText: draft.title }).first()).toBeVisible({ timeout: 20000 })

			await page.reload()
			await page.waitForURL(/\/profile\?tab=drafts$/)
			await expect(page.locator("article", { hasText: draft.title }).first()).toBeVisible({ timeout: 20000 })
		})
	})

	test.describe("Draft publication", () => {
		test.use({ viewport: DESKTOP_VIEWPORT })

		test("Edit draft → Post Now → draft disappears from Drafts, appears in My posts", async ({ page }) => {
			const draftTitle = "Draft to publish"
			const draftContent = "This draft will be published via Post Now. It has enough length."
			const draftId = "draft-publish-001"

			let postPublished = false

			// 1. Мокаем создание черновика (POST /posts/draft)
			await page.route("**/posts/draft", async (route) => {
				if (route.request().method() === "POST") {
					await route.fulfill({
						status: 200,
						contentType: "application/json",
						body: JSON.stringify({
							id: draftId,
							title: draftTitle,
							content: draftContent,
							preview: draftContent.slice(0, 80),
							author_username: MOCK_AUTH_USER.username,
							author_id: MOCK_AUTH_USER.id,
							author_avatar: "",
							published_at: new Date().toISOString(),
							comments_count: 0,
							image_urls: [],
							is_published: false,
							updated_at: new Date().toISOString(),
						}),
					})
				} else {
					await route.continue()
				}
			})

			// 2. Мокаем GET /posts/:id (для загрузки редактора) и PUT (публикация)
			await page.route(`**/posts/${draftId}*`, async (route) => {
				if (route.request().method() === "GET") {
					await route.fulfill({
						status: 200,
						contentType: "application/json",
						body: JSON.stringify({
							id: draftId,
							title: draftTitle,
							content: draftContent,
							preview: draftContent.slice(0, 80),
							author_id: MOCK_AUTH_USER.id,
							author_username: MOCK_AUTH_USER.username,
							author_avatar: "",
							published_at: new Date().toISOString(),
							comments_count: 0,
							image_urls: [],
							is_published: false,
							updated_at: new Date().toISOString(),
						}),
					})
					return
				}
				if (route.request().method() === "PUT") {
					const body = route.request().postDataJSON() as { is_published?: boolean }
					if (body?.is_published === true) {
						postPublished = true
						await route.fulfill({
							status: 200,
							contentType: "application/json",
							body: JSON.stringify({
								id: draftId,
								title: draftTitle,
								content: draftContent,
								preview: draftContent.slice(0, 80),
								author_id: MOCK_AUTH_USER.id,
								author_username: MOCK_AUTH_USER.username,
								author_avatar: "",
								published_at: new Date().toISOString(),
								comments_count: 0,
								image_urls: [],
								is_published: true,
								updated_at: new Date().toISOString(),
							}),
						})
						return
					}
				}
				await route.continue()
			})

			// 3. Динамические моки для /users/me/drafts и /users/me/posts
			await page.route("**/users/me/drafts*", async (route) => {
				if (postPublished) {
					await route.fulfill({
						status: 200,
						contentType: "application/json",
						body: JSON.stringify({ items: [], total: 0 }),
					})
				} else {
					await route.fulfill({
						status: 200,
						contentType: "application/json",
						body: JSON.stringify({
							items: [
								{
									id: draftId,
									title: draftTitle,
									preview: draftContent.slice(0, 80),
									author_username: MOCK_AUTH_USER.username,
									author_id: MOCK_AUTH_USER.id,
									author_avatar: "",
									published_at: new Date().toISOString(),
									updated_at: new Date().toISOString(),
									comments_count: 0,
									image_urls: [],
									likes_count: 0,
									is_liked: false,
									is_saved: false,
									is_published: false,
								},
							],
							total: 1,
						}),
					})
				}
			})

			await page.route("**/users/me/posts*", async (route) => {
				if (postPublished) {
					await route.fulfill({
						status: 200,
						contentType: "application/json",
						body: JSON.stringify({
							items: [
								{
									id: draftId,
									title: draftTitle,
									preview: draftContent.slice(0, 80),
									author_username: MOCK_AUTH_USER.username,
									author_id: MOCK_AUTH_USER.id,
									author_avatar: "",
									published_at: new Date().toISOString(),
									updated_at: new Date().toISOString(),
									comments_count: 0,
									image_urls: [],
									likes_count: 0,
									is_liked: false,
									is_saved: false,
									is_published: true,
								},
							],
							total: 1,
						}),
					})
				} else {
					await route.fulfill({
						status: 200,
						contentType: "application/json",
						body: JSON.stringify({ items: [], total: 0 }),
					})
				}
			})

			await page.goto("/profile", { waitUntil: "domcontentloaded" })
			await page.getByRole("button", { name: "Drafts" }).click()
			await page.waitForURL(/\/profile\?tab=drafts$/)

			const draftCard = page.locator("article", { hasText: draftTitle }).first()
			await expect(draftCard).toBeVisible({ timeout: 20000 })
			await draftCard.getByRole("button", { name: "Edit" }).click()

			await page.waitForURL(new RegExp(`/edit-post/${draftId}$`), { timeout: 20000 })

			await expect(page.locator("form")).toBeVisible({ timeout: 60000 })
			const titleInput = page.getByPlaceholder("Enter post title")
			await expect(titleInput).toBeVisible({ timeout: 15000 })
			await expect(titleInput).toHaveValue(draftTitle)

			await Promise.all([
				page.waitForURL(/\/profile(\?.*)?$/, { timeout: 20000 }),
				page.getByRole("button", { name: "Post Now" }).click(),
			])

			expect(postPublished).toBe(true)

			await page.getByRole("button", { name: "Drafts" }).click()
			await page.waitForURL(/\/profile\?tab=drafts$/)
			await expect(page.locator("article", { hasText: draftTitle })).toHaveCount(0, { timeout: 15000 })

			await page.getByRole("button", { name: "My posts" }).click()
			await page.waitForURL(/\/profile$/)
			await expect(page.locator("article", { hasText: draftTitle }).first()).toBeVisible({ timeout: 15000 })
		})
	})

	test.describe("Regression: My posts delete still works", () => {
		test.use({ viewport: DESKTOP_VIEWPORT })

		test("Delete published post from My posts works without reload", async ({ page }) => {
			const publishedPost = {
				id: "pub-delete-001",
				title: "Published post to delete",
				preview: "Published preview",
				author_username: MOCK_AUTH_USER.username,
				author_avatar: "",
				published_at: new Date().toISOString(),
				comments_count: 0,
				image_urls: [],
				likes_count: 0,
				is_liked: false,
				is_saved: false,
				is_published: true,
				content: "Content for published post",
				updated_at: new Date().toISOString(),
				author_id: MOCK_AUTH_USER.id,
			}

			await mockProfilePostsApi(page, { posts: [publishedPost] })

			await page.route(`**/posts/${publishedPost.id}`, async (route) => {
				if (route.request().method() === "DELETE") {
					await route.fulfill({ status: 204, body: "" })
				} else {
					await route.continue()
				}
			})

			await gotoProfile(page)
			await page.getByRole("button", { name: "My posts" }).click()
			await page.waitForURL(/\/profile$/)

			const card = page.locator("article", { hasText: publishedPost.title }).first()
			await expect(card).toBeVisible()

			await card.getByRole("button", { name: "Delete" }).click()
			const modal = page.getByRole("dialog", { name: "Delete post confirmation" })
			await expect(modal).toBeVisible()

			const deleteResponse = page.waitForResponse(
				(res) => res.url().includes(`/posts/${publishedPost.id}`) && res.request().method() === "DELETE",
			)
			await modal.getByRole("button", { name: "Delete" }).click()
			await deleteResponse

			await expect(modal).toHaveCount(0, { timeout: 10000 })
			await expect(page.locator("article", { hasText: publishedPost.title })).toHaveCount(0)
			await expect(page).toHaveURL(/\/profile$/)
		})
	})

	test.describe("Profile persistence after reload", () => {
		test.use({ viewport: DESKTOP_VIEWPORT })

		test("F5 on /profile keeps My posts loaded", async ({ page }) => {
			const mockPost = {
				id: "profile-f5-001",
				title: "Persistent profile post",
				preview: "This post should survive reload",
				author_username: MOCK_AUTH_USER.username,
				author_avatar: "",
				published_at: new Date().toISOString(),
				comments_count: 0,
				image_urls: [],
				likes_count: 0,
				is_liked: false,
				is_saved: false,
				is_published: true,
			}

			await mockProfilePostsApi(page, { posts: [mockPost], postsTotal: 1 })
			await page.goto("/profile", { waitUntil: "networkidle" })
			await expect(page.locator("article", { hasText: mockPost.title }).first()).toBeVisible()

			await page.reload()
			await page.waitForURL(/\/profile$/)
			await expect(page.locator("article", { hasText: mockPost.title }).first()).toBeVisible({
				timeout: 20000,
			})
			await expect(page.getByRole("button", { name: "My posts" })).toHaveAttribute("aria-selected", "true")
		})
	})
})