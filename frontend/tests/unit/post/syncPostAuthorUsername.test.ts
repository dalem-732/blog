import { describe, expect, it } from "vitest"
import {
	fetchingPosts,
	fetchingSavedPosts,
	postReducer,
	setEditPost,
	syncPostAuthorUsername,
} from "@/entities/post/model/slice"
import type { IPostFull, IPostShort } from "@/entities/post/model/types"

const makeShortPost = (overrides: Partial<IPostShort> = {}): IPostShort => ({
	id: "post-1",
	title: "Post title",
	preview: "Post preview",
	author_username: "OldUser",
	author_avatar: "",
	published_at: "2026-01-01T00:00:00Z",
	comments_count: 0,
	likes_count: 0,
	is_liked: false,
	...overrides,
})

const makeFullPost = (overrides: Partial<IPostFull> = {}): IPostFull => ({
	...makeShortPost(),
	content: "Full content",
	author_id: "user-1",
	image_urls: [],
	is_published: true,
	updated_at: "2026-01-01T00:00:00Z",
	...overrides,
})

const feedPage = (items: IPostShort[]) => ({ items, total: items.length })
const savedPage = (items: IPostShort[]) => ({ items, total: items.length })

describe("syncPostAuthorUsername", () => {
	it("обновляет author_username у своих постов в posts", () => {
		const state = postReducer(
			undefined,
			fetchingPosts(feedPage([
				makeShortPost({ id: "post-1", author_username: "OldUser" }),
				makeShortPost({ id: "post-2", author_username: "OtherUser" }),
			])),
		)

		const nextState = postReducer(
			state,
			syncPostAuthorUsername({ from: "OldUser", to: "NewUser" }),
		)

		expect(nextState.posts[0].author_username).toBe("NewUser")
		expect(nextState.posts[1].author_username).toBe("OtherUser")
	})

	it("сравнивает from без учёта регистра", () => {
		const state = postReducer(
			undefined,
			fetchingPosts(feedPage([makeShortPost({ author_username: "olduser" })])),
		)

		const nextState = postReducer(
			state,
			syncPostAuthorUsername({ from: "OLDUSER", to: "NewUser" }),
		)

		expect(nextState.posts[0].author_username).toBe("NewUser")
	})

	it("обновляет author_username в savedPosts", () => {
		const state = postReducer(
			undefined,
			fetchingSavedPosts(savedPage([makeShortPost({ id: "saved-1", author_username: "OldUser" })])),
		)

		const nextState = postReducer(
			state,
			syncPostAuthorUsername({ from: "OldUser", to: "NewUser" }),
		)

		expect(nextState.savedPosts[0].author_username).toBe("NewUser")
	})

	it("обновляет author_username в editPost, если автор совпадает", () => {
		const state = postReducer(
			undefined,
			setEditPost(makeFullPost({ author_username: "OldUser" })),
		)

		const nextState = postReducer(
			state,
			syncPostAuthorUsername({ from: "OldUser", to: "NewUser" }),
		)

		expect(nextState.editPost?.author_username).toBe("NewUser")
	})

	it("не меняет editPost другого автора", () => {
		const state = postReducer(
			undefined,
			setEditPost(makeFullPost({ author_username: "OtherUser" })),
		)

		const nextState = postReducer(
			state,
			syncPostAuthorUsername({ from: "OldUser", to: "NewUser" }),
		)

		expect(nextState.editPost?.author_username).toBe("OtherUser")
	})

	it("не меняет посты, если from не совпадает ни с одним author_username", () => {
		const posts = [
			makeShortPost({ id: "post-1", author_username: "Alpha" }),
			makeShortPost({ id: "post-2", author_username: "Beta" }),
		]
		const state = postReducer(undefined, fetchingPosts(feedPage(posts)))

		const nextState = postReducer(
			state,
			syncPostAuthorUsername({ from: "Gamma", to: "Delta" }),
		)

		expect(nextState.posts).toEqual(posts)
	})
})
