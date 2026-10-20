import { describe, expect, it } from "vitest"
import { isAdmin, canEditPost, canDeletePost } from "@/entities/user"
import type { IUser } from "@/entities/user/model/types"
import type { IPostFull } from "@/entities/post/model/types"

const makeUser = (overrides: Partial<IUser> = {}): IUser => ({
	id: "user-1",
	email: "user@example.com",
	username: "testuser",
	avatar_url: "",
	role: "user",
	is_verified: true,
	created_at: "2026-01-01T00:00:00Z",
	...overrides,
})

const makePost = (overrides: Partial<IPostFull> = {}): IPostFull => ({
	id: "post-1",
	title: "Test post",
	preview: "Preview text",
	content: "Full content",
	author_username: "testuser",
	author_id: "user-1",
	author_avatar: "",
	published_at: "2026-01-01T00:00:00Z",
	comments_count: 0,
	likes_count: 0,
	is_liked: false,
	image_urls: [],
	is_published: true,
	updated_at: "2026-01-01T00:00:00Z",
	...overrides,
})

describe("isAdmin", () => {
	it("returns true for admin user", () => {
		const admin = makeUser({ role: "admin" })
		expect(isAdmin(admin)).toBe(true)
	})

	it("returns false for regular user", () => {
		const user = makeUser({ role: "user" })
		expect(isAdmin(user)).toBe(false)
	})

	it("returns false for null user", () => {
		expect(isAdmin(null)).toBe(false)
	})
})

describe("canEditPost", () => {
	const post = makePost()

	it("returns true for post owner", () => {
		const owner = makeUser({ id: "user-1", username: "testuser" })
		expect(canEditPost(owner, post)).toBe(true)
	})

	it("returns false for non-owner regular user", () => {
		const user = makeUser({ id: "user-2", username: "otheruser" })
		expect(canEditPost(user, post)).toBe(false)
	})

	it("returns false for admin on someone else's post (ТЗ: admin не редактирует чужие)", () => {
		const admin = makeUser({ id: "admin-1", username: "admin", role: "admin" })
		expect(canEditPost(admin, post)).toBe(false)
	})

	it("returns false for guest", () => {
		expect(canEditPost(null, post)).toBe(false)
	})

	it("returns false when post is null", () => {
		const owner = makeUser()
		expect(canEditPost(owner, null)).toBe(false)
	})
})

describe("canDeletePost", () => {
	const post = makePost()

	it("returns true for post owner", () => {
		const owner = makeUser({ id: "user-1", username: "testuser" })
		expect(canDeletePost(owner, post)).toBe(true)
	})

	it("returns false for non-owner regular user", () => {
		const user = makeUser({ id: "user-2", username: "otheruser" })
		expect(canDeletePost(user, post)).toBe(false)
	})

	it("returns true for admin on someone else's post", () => {
		const admin = makeUser({ id: "admin-1", username: "admin", role: "admin" })
		expect(canDeletePost(admin, post)).toBe(true)
	})

	it("returns true for admin on their own post", () => {
		const admin = makeUser({
			id: "user-1",
			username: "testuser",
			role: "admin",
		})
		expect(canDeletePost(admin, post)).toBe(true)
	})

	it("returns false for guest", () => {
		expect(canDeletePost(null, post)).toBe(false)
	})

	it("returns false when post is null", () => {
		const owner = makeUser()
		expect(canDeletePost(owner, null)).toBe(false)
	})
})
