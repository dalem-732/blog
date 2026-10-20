import { describe, expect, it } from "vitest"
import { applyServerListFilters } from "../../e2e/helpers/serverListFilters"

const quietPost = {
	id: "quiet",
	title: "Quiet post",
	preview: "No engagement",
	published_at: "2026-04-10T10:00:00.000Z",
	comments_count: 0,
	likes_count: 0,
	saves_count: 0,
}

const popularByLikes = {
	id: "liked",
	title: "Liked post",
	preview: "Many likes",
	published_at: "2026-04-22T16:00:00.000Z",
	comments_count: 0,
	likes_count: 8,
	saves_count: 0,
}

const popularByComments = {
	id: "commented",
	title: "Discussed post",
	preview: "Many comments",
	published_at: "2026-04-20T12:00:00.000Z",
	comments_count: 5,
	likes_count: 0,
	saves_count: 0,
}

const allPosts = [quietPost, popularByLikes, popularByComments]

describe("applyServerListFilters", () => {
	it("filters by search across title, preview and author", () => {
		const posts = [
			{ ...quietPost, author_username: "alpha-user" },
			{ ...popularByLikes, title: "Beta headline" },
		]
		const url = new URL("http://localhost/posts?search=beta")

		expect(applyServerListFilters(posts, url)).toHaveLength(1)
		expect(applyServerListFilters(posts, url)[0].id).toBe("liked")
	})

	it("filters popular posts by likes, comments or saves", () => {
		const url = new URL("http://localhost/posts?popular=true")

		expect(applyServerListFilters(allPosts, url).map((post) => post.id)).toEqual([
			"liked",
			"commented",
		])
	})

	it("filters by published date range", () => {
		const url = new URL("http://localhost/posts?published_from=2026-04-20&published_to=2026-04-22")

		expect(applyServerListFilters(allPosts, url).map((post) => post.id)).toEqual([
			"liked",
			"commented",
		])
	})

	it("filters drafts by updated date range", () => {
		const drafts = [
			{ ...quietPost, updated_at: "2026-03-01T10:00:00.000Z" },
			{ ...popularByLikes, updated_at: "2026-05-01T10:00:00.000Z" },
		]
		const url = new URL("http://localhost/users/me/drafts?updated_from=2026-04-01")

		expect(
			applyServerListFilters(drafts, url, { dateField: "updated" }).map((post) => post.id),
		).toEqual(["liked"])
	})

	it("sorts by likes descending with published_at tie-breaker", () => {
		const posts = [
			{ ...quietPost, id: "a", likes_count: 2, published_at: "2026-04-01T10:00:00.000Z" },
			{ ...quietPost, id: "b", likes_count: 5, published_at: "2026-04-02T10:00:00.000Z" },
			{ ...quietPost, id: "c", likes_count: 5, published_at: "2026-04-03T10:00:00.000Z" },
		]
		const url = new URL("http://localhost/posts?sort=likes")

		expect(applyServerListFilters(posts, url).map((post) => post.id)).toEqual(["c", "b", "a"])
	})

	it("sorts by oldest published date", () => {
		const url = new URL("http://localhost/posts?sort=oldest")

		expect(applyServerListFilters(allPosts, url).map((post) => post.id)).toEqual([
			"quiet",
			"commented",
			"liked",
		])
	})

	it("sorts saved posts by saved_at descending", () => {
		const posts = [
			{ ...quietPost, id: "older-save", saved_at: "2026-04-01T10:00:00.000Z" },
			{ ...popularByLikes, id: "newer-save", saved_at: "2026-04-03T10:00:00.000Z" },
		]
		const url = new URL("http://localhost/posts/saved?sort=saved_at")

		expect(applyServerListFilters(posts, url).map((post) => post.id)).toEqual([
			"newer-save",
			"older-save",
		])
	})

	it("applies search, popular and sort together", () => {
		const posts = [
			{ ...quietPost, title: "Alpha quiet" },
			{ ...popularByComments, title: "Alpha hot", likes_count: 1 },
			{ ...popularByLikes, title: "Beta hot", likes_count: 3 },
		]
		const url = new URL("http://localhost/posts?search=alpha&popular=true&sort=likes")

		expect(applyServerListFilters(posts, url).map((post) => post.id)).toEqual(["commented"])
	})
})
