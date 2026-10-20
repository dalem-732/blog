import { describe, expect, it } from "vitest"
import {
	addSavedPost,
	errorSavedPosts,
	fetchingPosts,
	loadingSavedPosts,
	postReducer,
	removeSavedPost,
	setSavedPosts,
	toggleSavedInPostList,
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

const savedPage = (items: IPostShort[]) => ({ items, total: items.length })
const feedPage = (items: IPostShort[]) => ({ items, total: items.length })

describe("saved posts slice", () => {
	it("addSavedPost добавляет пост в начало savedPosts", () => {
		const post = makeShortPost({ id: "saved-1" })
		const nextState = postReducer(undefined, addSavedPost(post))

		expect(nextState.savedPosts).toHaveLength(1)
		expect(nextState.savedPosts[0].id).toBe("saved-1")
	})

	it("addSavedPost не дублирует пост с тем же id", () => {
		const post = makeShortPost({ id: "saved-1", title: "First" })
		let state = postReducer(undefined, addSavedPost(post))
		state = postReducer(state, addSavedPost(makeShortPost({ id: "saved-1", title: "Second" })))

		expect(state.savedPosts).toHaveLength(1)
		expect(state.savedPosts[0].title).toBe("First")
	})

	it("removeSavedPost убирает пост из savedPosts и уменьшает savedTotal", () => {
		let state = postReducer(
			undefined,
			setSavedPosts(savedPage([makeShortPost({ id: "a" }), makeShortPost({ id: "b" })])),
		)
		state = postReducer(state, removeSavedPost("a"))

		expect(state.savedPosts.map((p) => p.id)).toEqual(["b"])
		expect(state.savedTotal).toBe(1)
	})

	it("toggleSavedInPostList синхронизирует is_saved в posts и savedPosts", () => {
		let state = postReducer(
			undefined,
			fetchingPosts(feedPage([makeShortPost({ id: "feed-1", is_saved: false })])),
		)
		state = postReducer(state, setSavedPosts(savedPage([makeShortPost({ id: "feed-1", is_saved: false })])))
		state = postReducer(state, toggleSavedInPostList({ postId: "feed-1", saved: true }))

		expect(state.posts[0].is_saved).toBe(true)
		expect(state.savedPosts[0].is_saved).toBe(true)
	})

	it("toggleSavedInPostList обновляет editPost при совпадении id", () => {
		const post = makeShortPost({ id: "feed-1", is_saved: false })
		let state = postReducer(undefined, fetchingPosts(feedPage([post])))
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
		state = postReducer(state, toggleSavedInPostList({ postId: "feed-1", saved: true }))
		expect(state.editPost?.is_saved).toBe(true)
	})

	it("toggleSavedInPostList обновляет только posts, если поста нет в savedPosts", () => {
		const state = postReducer(
			postReducer(undefined, fetchingPosts(feedPage([makeShortPost({ id: "feed-only" })]))),
			toggleSavedInPostList({ postId: "feed-only", saved: true }),
		)

		expect(state.posts[0].is_saved).toBe(true)
		expect(state.savedPosts).toHaveLength(0)
	})

	it("setSavedPosts заполняет список, total и сбрасывает loading/error", () => {
		let state = postReducer(undefined, loadingSavedPosts(true))
		state = postReducer(state, errorSavedPosts("boom"))
		state = postReducer(state, setSavedPosts(savedPage([makeShortPost({ id: "saved-1" })])))

		expect(state.savedPosts).toHaveLength(1)
		expect(state.savedTotal).toBe(1)
		expect(state.savedIsLoading).toBe(false)
		expect(state.savedError).toBeNull()
	})

	it("errorSavedPosts сохраняет сообщение и сбрасывает loading", () => {
		let state = postReducer(undefined, loadingSavedPosts(true))
		state = postReducer(state, errorSavedPosts("Failed to load saved posts"))

		expect(state.savedError).toBe("Failed to load saved posts")
		expect(state.savedIsLoading).toBe(false)
	})
})
