import { test, expect, type Page } from "@playwright/test"
import { mockCurrentUser, mockPostsApi, setAuthToken } from "./helpers/posts-list"
import { expectPostEditorContent, expectPostFormBackButton } from "./helpers/post-form"

const MOCK_USER = {
	id: "00000000-0000-0000-0000-000000000001",
	email: "user@example.com",
	username: "user",
	role: "user",
}

const POST_ID = "021e2bcf-df5c-4460-9203-f6fc019afd4b"
const MISSING_POST_ID = "00000000-0000-0000-0000-000000000000"

const FEED_PREVIEW = "Short preview text for feed card display only."

const FULL_CONTENT
	= "This is the full post content loaded via GET /posts/:id for the edit form e2e test."

const MOCK_POST = {
	id: POST_ID,
	title: "Direct link post title",
	content: FULL_CONTENT,
	preview: FEED_PREVIEW,
	author_id: MOCK_USER.id,
	author_username: MOCK_USER.username,
	author_avatar: "",
	published_at: "2026-01-01T00:00:00.000Z",
	comments_count: 0,
	image_urls: [] as string[],
	is_published: true,
	updated_at: "2026-01-01T00:00:00.000Z",
}

async function setupAuthenticatedUser(page: Page) {
	// Сессия — HttpOnly cookie, а не localStorage. GET /users/me ниже
	// перехвачен моком и вернёт MOCK_USER независимо от значения cookie,
	// cookie ставим только для реалистичности окружения.
	await setAuthToken(page)
	await page.route("**/users/me", async (route) => {
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify(MOCK_USER),
		})
	})
}

async function routeFullPostById(page: Page, post: typeof MOCK_POST) {
	await page.route(`**/posts/${post.id}`, async (route) => {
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

test("Authenticated direct /edit-post/:id loads post into the form", async ({ page }) => {
	await setupAuthenticatedUser(page)
	await routeFullPostById(page, MOCK_POST)

	await page.goto(`/edit-post/${POST_ID}`)
	await expect(page).toHaveURL(new RegExp(`/edit-post/${POST_ID}$`))
	await expect(page.getByTestId("auth-modal")).toHaveCount(0)
	await expect(page.getByPlaceholder("Enter post title")).toBeVisible({ timeout: 60000 })
	await expect(page.getByPlaceholder("Enter post title")).toHaveValue(MOCK_POST.title, { timeout: 60000 })
	await expect(page.getByText("Edit Post").first()).toHaveCount(1)
	await expectPostFormBackButton(page)
	await expectPostEditorContent(page, FULL_CONTENT)
	await expect(page.locator(".CodeMirror-code")).not.toContainText(FEED_PREVIEW)
})

test("Edit from feed loads full post content, not feed preview", async ({ page }) => {
	await setAuthToken(page)
	await mockCurrentUser(page, MOCK_USER)

	const feedPost = {
		id: POST_ID,
		title: "Feed edit regression title",
		preview: FEED_PREVIEW,
		author_id: MOCK_USER.id,
		author_username: MOCK_USER.username,
		author_avatar: "",
		published_at: "2026-01-01T00:00:00.000Z",
		comments_count: 0,
		image_urls: [] as string[],
	}

	const fullPost = {
		...feedPost,
		content: FULL_CONTENT,
		is_published: true,
		updated_at: "2026-01-01T00:00:00.000Z",
	}

	await mockPostsApi(page, [feedPost])
	await routeFullPostById(page, fullPost)

	await page.goto("/")
	const article = page.locator("article", { hasText: feedPost.title }).first()
	await expect(article).toBeVisible({ timeout: 20000 })

	await Promise.all([
		page.waitForURL(new RegExp(`/edit-post/${POST_ID}$`)),
		article.locator(".flex.gap-5 button").first().click(),
	])

	await expect(page.getByPlaceholder("Enter post title")).toHaveValue(feedPost.title, { timeout: 20000 })
	await expectPostEditorContent(page, FULL_CONTENT)
	await expect(page.locator(".CodeMirror-code")).not.toContainText(FEED_PREVIEW)
})

test("Authenticated /edit-post/:id for missing post shows 404, not server error", async ({ page }) => {
	await setupAuthenticatedUser(page)
	await page.route(`**/posts/${MISSING_POST_ID}`, async (route) => {
		await route.fulfill({
			status: 404,
			contentType: "application/json",
			body: JSON.stringify({ detail: "Post not found" }),
		})
	})

	await page.goto(`/edit-post/${MISSING_POST_ID}`, { waitUntil: "networkidle" })
	await expect(page).toHaveURL(new RegExp(`/edit-post/${MISSING_POST_ID}$`))
	await expect(page.getByText("Post not found").first()).toBeVisible({ timeout: 20000 })
	await expect(page.getByText("Internal Server Error")).toHaveCount(0)
	await expect(page.getByPlaceholder("Enter post title")).toHaveCount(0)
})

test("Edit post → New post in header clears the form", async ({ page }) => {
	await setupAuthenticatedUser(page)
	await routeFullPostById(page, MOCK_POST)

	await page.goto(`/edit-post/${POST_ID}`)
	await expect(page.getByPlaceholder("Enter post title")).toHaveValue(MOCK_POST.title, { timeout: 60000 })
	await expectPostEditorContent(page, FULL_CONTENT)

	await page.getByTitle("New post").click()
	await expect(page).toHaveURL(/\/posts\/new$/)
	await expect(page.getByText("Create New Post").first()).toBeVisible()
	await expect(page.getByPlaceholder("Enter post title")).toHaveValue("")
	await expect(page.locator(".CodeMirror-code")).not.toContainText(FULL_CONTENT)
})

test("New post draft → edit post loads edit data, not draft", async ({ page }) => {
	await setupAuthenticatedUser(page)
	await routeFullPostById(page, MOCK_POST)

	await page.goto("/posts/new")
	await page.getByPlaceholder("Enter post title").fill("Draft title from create")
	const editor = page.locator(".CodeMirror").first()
	await editor.click()
	await page.keyboard.type("Draft content that must not appear in edit form")

	await page.goto(`/edit-post/${POST_ID}`)
	await expect(page).toHaveURL(new RegExp(`/edit-post/${POST_ID}$`))
	await expect(page.getByPlaceholder("Enter post title")).toHaveValue(MOCK_POST.title, { timeout: 60000 })
	await expectPostEditorContent(page, FULL_CONTENT)
	await expect(page.locator(".CodeMirror-code")).not.toContainText("Draft content that must not appear in edit form")
})

test.describe("Edit post — Back button", () => {
	test.use({ viewport: { width: 390, height: 844 } })

	test("Back is visible on mobile edit post", async ({ page }) => {
		await setupAuthenticatedUser(page)
		await routeFullPostById(page, MOCK_POST)

		await page.goto(`/edit-post/${POST_ID}`)
		await expect(page.getByPlaceholder("Enter post title")).toHaveValue(MOCK_POST.title, { timeout: 60000 })
		await expectPostFormBackButton(page)
	})
})