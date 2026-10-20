// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest"
import { configureStore } from "@reduxjs/toolkit"
import {
	postReducer,
	toggleLikedInPostList,
	incrementLikesCount,
	decrementLikesCount,
	fetchingPosts,
	fetchingProfilePosts,
	fetchingSavedPosts,
} from "@/entities/post/model/slice"
import { likePost, unlikePost } from "@/entities/post/model/actions"
import type { IPostShort, IPostState } from "@/entities/post/model/types"

vi.mock("@/shared/api/config", () => ({
	privateApi: {
		post: vi.fn(),
		delete: vi.fn(),
	},
}))

const makePost = (id: string, is_liked = false, likes_count = 0): IPostShort => ({
	id,
	title: "Title",
	preview: "Preview",
	author_username: "user",
	author_avatar: "",
	published_at: "2026-01-01T00:00:00Z",
	comments_count: 0,
	likes_count,
	is_liked,
})

const emptyPostState = (): IPostState => ({
	posts: [],
	feedTotal: 0,
	isLoading: false,
	error: null,
	profilePosts: [],
	profileTotal: 0,
	profileIsLoading: false,
	profileError: null,
	savedPosts: [],
	savedTotal: 0,
	savedIsLoading: false,
	savedError: null,
	editPost: null,
	editPostLoading: false,
	editPostError: null,
	editPostErrorStatus: null,
})

const stateWithPostInAllLists = (post: IPostShort): IPostState => ({
	...emptyPostState(),
	posts: [post],
	feedTotal: 1,
	profilePosts: [{ ...post }],
	profileTotal: 1,
	savedPosts: [{ ...post }],
})

describe("likes reducers", () => {
	it("toggleLikedInPostList синхронизирует is_liked в posts, profilePosts, savedPosts", () => {
		const post = makePost("p1", false, 5)
		let state = postReducer(undefined, fetchingPosts({ items: [post], total: 1 }))
		state = postReducer(state, fetchingProfilePosts({ items: [{ ...post }], total: 1 }))
		state = postReducer(state, fetchingSavedPosts({ items: [{ ...post }], total: 1 }))
		state = postReducer(state, toggleLikedInPostList({ postId: "p1", liked: true }))
		expect(state.posts[0].is_liked).toBe(true)
		expect(state.profilePosts[0].is_liked).toBe(true)
		expect(state.savedPosts[0].is_liked).toBe(true)
	})

	it("incrementLikesCount и decrementLikesCount синхронизируют likes_count в трёх списках", () => {
		const post = makePost("p1", false, 2)
		let state = postReducer(undefined, fetchingPosts({ items: [post], total: 1 }))
		state = postReducer(state, fetchingProfilePosts({ items: [{ ...post }], total: 1 }))
		state = postReducer(state, fetchingSavedPosts({ items: [{ ...post }], total: 1 }))

		state = postReducer(state, incrementLikesCount("p1"))
		expect(state.posts[0].likes_count).toBe(3)
		expect(state.profilePosts[0].likes_count).toBe(3)
		expect(state.savedPosts[0].likes_count).toBe(3)

		state = postReducer(state, decrementLikesCount("p1"))
		expect(state.posts[0].likes_count).toBe(2)
		expect(state.profilePosts[0].likes_count).toBe(2)
		expect(state.savedPosts[0].likes_count).toBe(2)

		state = postReducer(state, decrementLikesCount("p1"))
		state = postReducer(state, decrementLikesCount("p1"))
		expect(state.posts[0].likes_count).toBe(0)
	})

	it("toggleLikedInPostList обновляет editPost при совпадении id", () => {
		const post = makePost("p1", false, 1)
		let state = postReducer(undefined, fetchingPosts({ items: [post], total: 1 }))
		state = {
			...state,
			editPost: {
				...post,
				content: "Body",
				author_id: "author-1",
				image_urls: [],
				is_published: true,
				updated_at: "2026-01-01T00:00:00Z",
			},
		}
		state = postReducer(state, toggleLikedInPostList({ postId: "p1", liked: true }))
		expect(state.editPost?.is_liked).toBe(true)
	})

	it("incrementLikesCount и decrementLikesCount обновляют editPost при совпадении id", () => {
		const post = makePost("p1", false, 2)
		let state = postReducer(undefined, fetchingPosts({ items: [post], total: 1 }))
		state = {
			...state,
			editPost: {
				...post,
				content: "Body",
				author_id: "author-1",
				image_urls: [],
				is_published: true,
				updated_at: "2026-01-01T00:00:00Z",
			},
		}
		state = postReducer(state, incrementLikesCount("p1"))
		expect(state.editPost?.likes_count).toBe(3)
		state = postReducer(state, decrementLikesCount("p1"))
		expect(state.editPost?.likes_count).toBe(2)
	})
})

describe("likePost / unlikePost thunks", () => {
	it("likePost.fulfilled обновляет is_liked и likes_count во всех списках", async () => {
		const { privateApi: mockedApi } = await import("@/shared/api/config")
		vi.mocked(mockedApi.post).mockResolvedValue({ data: {} })

		const store = configureStore({
			reducer: { post: postReducer },
			preloadedState: { post: stateWithPostInAllLists(makePost("p1", false, 1)) },
		})

		const result = await store.dispatch(likePost("p1"))
		expect(likePost.fulfilled.match(result)).toBe(true)

		const state = store.getState().post
		for (const list of [state.posts, state.profilePosts, state.savedPosts]) {
			expect(list[0].is_liked).toBe(true)
			expect(list[0].likes_count).toBe(2)
		}
	})

	it("likePost.rejected не меняет состояние", async () => {
		const { privateApi: mockedApi } = await import("@/shared/api/config")
		vi.mocked(mockedApi.post).mockRejectedValue(new Error("Conflict"))

		const store = configureStore({
			reducer: { post: postReducer },
			preloadedState: { post: stateWithPostInAllLists(makePost("p1", false, 0)) },
		})

		const result = await store.dispatch(likePost("p1"))
		expect(likePost.rejected.match(result)).toBe(true)

		const state = store.getState().post
		expect(state.posts[0].is_liked).toBe(false)
		expect(state.posts[0].likes_count).toBe(0)
	})

	it("unlikePost.rejected не меняет состояние", async () => {
		const { privateApi: mockedApi } = await import("@/shared/api/config")
		vi.mocked(mockedApi.delete).mockRejectedValue(new Error("Not found"))

		const store = configureStore({
			reducer: { post: postReducer },
			preloadedState: { post: stateWithPostInAllLists(makePost("p1", true, 1)) },
		})

		const result = await store.dispatch(unlikePost("p1"))
		expect(unlikePost.rejected.match(result)).toBe(true)

		const state = store.getState().post
		expect(state.posts[0].is_liked).toBe(true)
		expect(state.posts[0].likes_count).toBe(1)
	})
})
