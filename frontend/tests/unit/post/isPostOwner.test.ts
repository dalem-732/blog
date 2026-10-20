import { describe, expect, it } from "vitest"
import { isPostOwner } from "@/entities/post/model/helpers"
import type { IUser } from "@/entities/user/model/types"
import type { IPostFull, IPostShort } from "@/entities/post/model/types"

const makeUser = (overrides: Partial<IUser> = {}): IUser => ({
	id: "user-1",
	email: "user@example.com",
	username: "UserOne",
	avatar_url: "",
	role: "user",
	is_verified: true,
	created_at: "2026-01-01T00:00:00Z",
	...overrides,
})

const makeShortPost = (overrides: Partial<IPostShort> = {}): IPostShort => ({
	id: "post-1",
	title: "Post title",
	preview: "Post preview",
	author_username: "UserOne",
	author_avatar: "",
	published_at: "2026-01-01T00:00:00Z",
	comments_count: 0,
	image_urls: [],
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

describe("isPostOwner", () => {
	it("возвращает false для неавторизованного пользователя", () => {
		expect(isPostOwner(null, makeShortPost())).toBe(false)
	})

	it("для полного поста сравнивает по author_id", () => {
		const user = makeUser({ id: "owner-id", username: "OtherName" })
		const post = makeFullPost({ author_id: "owner-id", author_username: "AnotherUser" })

		expect(isPostOwner(user, post)).toBe(true)
	})

	it("для полного поста с несовпадающим author_id возвращает false, даже при совпадении username", () => {
		const user = makeUser({ id: "user-a", username: "same-name" })
		const post = makeFullPost({ author_id: "user-b", author_username: "same-name" })

		expect(isPostOwner(user, post)).toBe(false)
	})

	it("для короткого поста сравнивает username без учета регистра", () => {
		const user = makeUser({ username: "UsErOnE" })
		const post = makeShortPost({ author_username: "userone" })

		expect(isPostOwner(user, post)).toBe(true)
	})

	it("для короткого поста возвращает false при несовпадении username", () => {
		const user = makeUser({ username: "user-a" })
		const post = makeShortPost({ author_username: "user-b" })

		expect(isPostOwner(user, post)).toBe(false)
	})

	it("для полного поста без author_id использует fallback по username", () => {
		const user = makeUser({ username: "FallbackUser" })
		const post = makeFullPost({ author_id: "", author_username: "fallbackuser" })

		expect(isPostOwner(user, post)).toBe(true)
	})
})
