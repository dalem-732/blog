// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"
import { configureStore } from "@reduxjs/toolkit"
import { Provider } from "react-redux"
import { createMemoryRouter, RouterProvider } from "react-router"
import type { ReactElement } from "react"
import { Post } from "@/entities/post/ui/Post"
import type { IPostShort } from "@/entities/post/model/types"
import { authReducer, setSessionActive } from "@/features/auth/model/slice"
import { userReducer, fetchingUsers } from "@/entities/user/model/slice"
import type { IUser } from "@/entities/user/model/types"

afterEach(cleanup)

const owner: IUser = {
	id: "00000000-0000-0000-0000-0000000000b2",
	email: "user-b@example.com",
	username: "user-b",
	avatar_url: "",
	role: "user",
	is_verified: true,
	created_at: "2026-01-01T00:00:00Z",
}

const basePost: IPostShort = {
	id: "post-detail-1",
	title: "Detail page post",
	preview: "Preview text",
	author_username: owner.username,
	author_avatar: "",
	published_at: "2026-01-15T12:00:00.000Z",
	comments_count: 5,
	likes_count: 2,
	is_liked: false,
	image_urls: [],
}

const renderDetailPost = (options: {
	post?: IPostShort
	user?: IUser | null
	isAuth?: boolean
	showDropdownMenu?: boolean
} = {}) => {
	const {
		post = basePost,
		user = owner,
		isAuth = true,
		showDropdownMenu = true,
	} = options

	const store = configureStore({
		reducer: {
			auth: authReducer,
			user: userReducer,
		},
	})

	if (isAuth) {
		store.dispatch(setSessionActive())
	}
	if (user) {
		store.dispatch(fetchingUsers(user))
	}

	const router = createMemoryRouter(
		[{
			path: "/",
			element: (
				<Post
					post={post}
					variant="detail"
					detailContent="Full post body for detail variant."
					showDropdownMenu={showDropdownMenu}
				/>
			),
		}],
		{ initialEntries: ["/"] },
	)

	const ui = (
		<Provider store={store}>
			<RouterProvider router={router} />
		</Provider>
	) as ReactElement

	return render(ui)
}

describe("Post detail variant", () => {
	beforeEach(() => {
		vi.spyOn(console, "error").mockImplementation(() => {})
	})

	afterEach(() => {
		vi.restoreAllMocks()
	})

	it("renders h1 title and full content", () => {
		renderDetailPost()

		expect(screen.getByRole("heading", { name: basePost.title, level: 1 })).toBeTruthy()
		expect(screen.getByText("Full post body for detail variant.")).toBeTruthy()
	})

	it("owner sees footer Edit, header like and dropdown actions", () => {
		renderDetailPost()

		expect(screen.getByTestId("post-footer-edit-btn")).toBeTruthy()
		expect(screen.getByTestId("post-like-btn")).toBeTruthy()
		expect(screen.getByRole("button", { name: "Post actions" })).toBeTruthy()
		expect(screen.getByTestId("post-likes-count").textContent).toBe("2")
		expect(screen.queryByRole("button", { name: "Discuss" })).toBeNull()
	})

	it("guest does not see footer Edit or post actions menu", () => {
		renderDetailPost({ isAuth: false, user: null, showDropdownMenu: false })

		expect(screen.queryByTestId("post-footer-edit-btn")).toBeNull()
		expect(screen.queryByRole("button", { name: "Post actions" })).toBeNull()
		expect(screen.getByTestId("post-like-btn")).toBeTruthy()
	})
})