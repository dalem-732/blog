import { describe, expect, it } from "vitest"
import {
	addPost,
	postReducer,
	removeProfileDraftIfPresent,
	upsertProfileDraft,
} from "@/entities/post/model/slice"
import type { IPostShort } from "@/entities/post/model/types"

const makeShortPost = (overrides: Partial<IPostShort> = {}): IPostShort => {
	const base: IPostShort = {
		id: "post-1",
		title: "Post title",
		preview: "Post preview",
		author_username: "author",
		author_avatar: "",
		published_at: "2026-01-01T00:00:00Z",
		comments_count: 0,
		likes_count: 0,
		is_liked: false,
	}
	return { ...base, ...overrides }
}

describe("draft profile slice", () => {
	it("upsertProfileDraft adds a new draft without clearing siblings", () => {
		const existingDraft = makeShortPost({ id: "draft-1", title: "First draft" })
		let state = postReducer(undefined, upsertProfileDraft(existingDraft))
		state = postReducer(state, upsertProfileDraft(makeShortPost({ id: "draft-2", title: "Second draft" })))

		expect(state.profilePosts.map((post) => post.id)).toEqual(["draft-2", "draft-1"])
		expect(state.profileTotal).toBe(2)
	})

	it("upsertProfileDraft updates an existing draft in place", () => {
		const initialDraft = makeShortPost({ id: "draft-1", title: "Old title" })
		let state = postReducer(undefined, upsertProfileDraft(initialDraft))
		state = postReducer(
			state,
			upsertProfileDraft(makeShortPost({ id: "draft-1", title: "Updated title" })),
		)

		expect(state.profilePosts).toHaveLength(1)
		expect(state.profilePosts[0]?.title).toBe("Updated title")
		expect(state.profileTotal).toBe(1)
	})

	it("removeProfileDraftIfPresent removes only the published draft", () => {
		let state = postReducer(undefined, upsertProfileDraft(makeShortPost({ id: "draft-1" })))
		state = postReducer(state, upsertProfileDraft(makeShortPost({ id: "draft-2" })))
		state = postReducer(state, removeProfileDraftIfPresent("draft-1"))

		expect(state.profilePosts.map((post) => post.id)).toEqual(["draft-2"])
		expect(state.profileTotal).toBe(1)
	})

	it("addPost does not touch profile drafts", () => {
		let state = postReducer(undefined, upsertProfileDraft(makeShortPost({ id: "draft-1" })))
		state = postReducer(state, addPost(makeShortPost({ id: "published-1" })))

		expect(state.profilePosts.map((post) => post.id)).toEqual(["draft-1"])
		expect(state.profileTotal).toBe(1)
		expect(state.posts.map((post) => post.id)).toEqual(["published-1"])
	})
})