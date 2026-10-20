// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { configureStore } from "@reduxjs/toolkit"
import { Provider } from "react-redux"
import { createMemoryRouter, RouterProvider } from "react-router"
import type { ReactElement } from "react"
import { Post } from "@/entities/post/ui/Post"
import type { IPostShort } from "@/entities/post/model/types"
import { authReducer } from "@/features/auth/model/slice"
import { userReducer } from "@/entities/user/model/slice"

// Post префетчит PostPage на mount — без мока после teardown сыпятся EnvironmentTeardownError.
vi.mock("@/pages/post-page/PostPage", () => ({
	default: () => null,
}))

afterEach(cleanup)

const basePost: IPostShort = {
	id: "post-1",
	title: "Sample title",
	preview: "Hello #alpha world",
	author_username: "author",
	author_avatar: "",
	published_at: "2026-01-15T12:00:00.000Z",
	comments_count: 0,
	likes_count: 0,
	is_liked: false,
}

const renderPost = (post: IPostShort = basePost, initialEntry = "/") => {
	const store = configureStore({
		reducer: {
			auth: authReducer,
			user: userReducer,
		},
	})

	const router = createMemoryRouter(
		[
			{ path: "/", element: <Post post={post} /> },
			{ path: "/posts/:id", element: <div>Post page</div> },
		],
		{ initialEntries: [initialEntry] },
	)

	const ui = (
		<Provider store={store}>
			<RouterProvider router={router} />
		</Provider>
	) as ReactElement

	return { ...render(ui), router }
}

describe("Post preview hashtags", () => {
	beforeEach(() => {
		localStorage.clear()
		vi.spyOn(console, "error").mockImplementation(() => { })
	})

	afterEach(() => {
		vi.restoreAllMocks()
	})

	it("рендерит хештег в превью стилизованным текстом без отдельной ссылки", () => {
		renderPost()

		expect(screen.queryByRole("link", { name: "#alpha" })).toBeNull()
		expect(screen.getByText("#alpha").className).toContain("text-brand")
		expect(screen.getByText(/Hello/)).toBeTruthy()
	})

	it("превью без хештегов не добавляет ссылок на поиск по тегу", () => {
		renderPost({ ...basePost, preview: "Plain preview text" })

		expect(screen.queryByRole("link", { name: /^#/ })).toBeNull()
	})

	it("клик по превью ведёт на страницу поста", () => {
		const { router } = renderPost()

		fireEvent.click(screen.getByRole("link", { name: /Sample title/ }))

		expect(router.state.location.pathname).toBe("/posts/post-1")
		expect(screen.getByText("Post page")).toBeTruthy()
	})
})
