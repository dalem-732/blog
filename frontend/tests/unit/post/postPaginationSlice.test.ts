import { describe, expect, it } from "vitest"
import {
	addPost,
	deletePostInState,
	fetchingPosts,
	fetchingProfilePosts,
	postReducer,
} from "@/entities/post/model/slice"
import type { IPostShort } from "@/entities/post/model/types"

const makeShortPost = (overrides: Partial<IPostShort> = {}): IPostShort => ({
	id: "post-1",
	title: "Post title",
	preview: "Post preview",
	author_username: "author",
	author_avatar: "",
	published_at: "2026-01-01T00:00:00Z",
	comments_count: 0,
	likes_count: 0,
	is_liked: false,
	...overrides,
})

describe("post pagination slice", () => {
	it("fetchingPosts stores page items and total from API", () => {
		const pageItems = [
			makeShortPost({ id: "page-1" }),
			makeShortPost({ id: "page-2" }),
		]
		const state = postReducer(
			undefined,
			fetchingPosts({ items: pageItems, total: 25 }),
		)

		expect(state.posts).toEqual(pageItems)
		expect(state.feedTotal).toBe(25)
		expect(state.isLoading).toBe(false)
		expect(state.error).toBe("")
	})

	it("fetchingProfilePosts stores page items and total from API", () => {
		const pageItems = [makeShortPost({ id: "profile-1" })]
		const state = postReducer(
			undefined,
			fetchingProfilePosts({ items: pageItems, total: 11 }),
		)

		expect(state.profilePosts).toEqual(pageItems)
		expect(state.profileTotal).toBe(11)
		expect(state.profileIsLoading).toBe(false)
		expect(state.profileError).toBeNull()
	})

	it("addPost prepends post and increments feedTotal", () => {
		let state = postReducer(
			undefined,
			fetchingPosts({ items: [makeShortPost({ id: "existing" })], total: 3 }),
		)
		state = postReducer(state, addPost(makeShortPost({ id: "new" })))

		expect(state.posts.map((p) => p.id)).toEqual(["new", "existing"])
		expect(state.feedTotal).toBe(4)
	})

	it("deletePostInState removes post from feed and profile lists and decrements totals", () => {
		const shared = makeShortPost({ id: "shared" })
		let state = postReducer(
			undefined,
			fetchingPosts({ items: [shared, makeShortPost({ id: "feed-only" })], total: 5 }),
		)
		state = postReducer(
			state,
			fetchingProfilePosts({ items: [shared], total: 2 }),
		)
		state = postReducer(state, deletePostInState("shared"))

		expect(state.posts.map((p) => p.id)).toEqual(["feed-only"])
		expect(state.profilePosts).toEqual([])
		expect(state.feedTotal).toBe(4)
		expect(state.profileTotal).toBe(1)
	})

	it("deletePostInState does not decrement totals below zero", () => {
		const state = postReducer(
			postReducer(undefined, fetchingPosts({ items: [], total: 0 })),
			deletePostInState("missing"),
		)

		expect(state.feedTotal).toBe(0)
		expect(state.profileTotal).toBe(0)
	})
})
