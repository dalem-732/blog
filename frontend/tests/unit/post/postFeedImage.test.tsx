// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"
import { configureStore } from "@reduxjs/toolkit"
import { Provider } from "react-redux"
import { createMemoryRouter, RouterProvider } from "react-router"
import type { ReactElement } from "react"
import { Post } from "@/entities/post/ui/Post"
import type { IPostShort } from "@/entities/post/model/types"
import { authReducer } from "@/features/auth/model/slice"
import { userReducer } from "@/entities/user/model/slice"

afterEach(cleanup)

const coverUrl = "https://example.com/post-cover.png"

const basePost: IPostShort = {
	id: "post-1",
	title: "Post with cover",
	preview: "Preview text",
	author_username: "author",
	author_avatar: "",
	published_at: "2026-01-15T12:00:00.000Z",
	comments_count: 0,
	likes_count: 0,
	is_liked: false,
	image_urls: [coverUrl],
}

const renderPost = (options: { post?: IPostShort; inProfile?: boolean } = {}) => {
	const { post = basePost, inProfile = false } = options

	const store = configureStore({
		reducer: {
			auth: authReducer,
			user: userReducer,
		},
	})

	const router = createMemoryRouter(
		[{ path: "/", element: <Post post={post} inProfile={inProfile} /> }],
		{ initialEntries: ["/"] },
	)

	const ui = (
		<Provider store={store}>
			<RouterProvider router={router} />
		</Provider>
	) as ReactElement

	return render(ui)
}

describe("Post feed cover image", () => {
	beforeEach(() => {
		localStorage.clear()
		vi.spyOn(console, "error").mockImplementation(() => {})
	})

	afterEach(() => {
		vi.restoreAllMocks()
	})

	it("shows cover image in feed when image_urls is non-empty", () => {
		renderPost()

		const cover = screen.getByRole("img", { name: basePost.title })
		expect(cover.getAttribute("src")).toBe(coverUrl)
		expect(cover.getAttribute("loading")).toBe("lazy")
	})

	it("hides cover image when image_urls is empty", () => {
		renderPost({ post: { ...basePost, image_urls: [] } })

		expect(screen.queryByRole("img", { name: basePost.title })).toBeNull()
	})

	it("shows cover image in profile post card when image_urls is non-empty", () => {
		renderPost({ inProfile: true })

		const cover = screen.getByRole("img", { name: basePost.title })
		expect(cover.getAttribute("src")).toBe(coverUrl)
	})
})
