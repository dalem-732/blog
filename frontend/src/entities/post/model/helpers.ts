import type { IUser } from "@/entities/user/model/types"
import type { IPostFull, IPostShort } from "./types"

export const isPostOwner = (currentUser: IUser | null, post: IPostShort | IPostFull) => {
	if (!currentUser) {
		return false
	}

	if ("author_id" in post && post.author_id) {
		return post.author_id === currentUser.id
	}

	return currentUser.username.toLowerCase() === post.author_username.toLowerCase()
}

export const formatPostDate = (publishedAt: string): string => {
	if (!publishedAt) return ""
	const publishedDate = new Date(publishedAt)
	const now = new Date()
	const isOlderThanYear = now.getTime() - publishedDate.getTime() >= 365 * 24 * 60 * 60 * 1000
	return publishedDate.toLocaleDateString("en-US", {
		day: "numeric",
		month: "long",
		...(isOlderThanYear ? { year: "numeric" } : {}),
	})
}
