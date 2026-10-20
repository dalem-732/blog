import type { IUser } from "./types"
import type { IPostShort, IPostFull } from "@/entities/post/model/types"
import { isPostOwner } from "@/entities/post/model/helpers"

export const isAdmin = (user: IUser | null): boolean => {
	return user?.role === "admin"
}

export const canEditPost = (currentUser: IUser | null, post: IPostShort | IPostFull | null | undefined): boolean => {
	if (!currentUser || !post) {
		return false
	}

	return isPostOwner(currentUser, post)
}

export const canDeletePost = (currentUser: IUser | null, post: IPostShort | IPostFull | null | undefined): boolean => {
	if (!currentUser || !post) {
		return false
	}

	if (isAdmin(currentUser)) {
		return true
	}

	return isPostOwner(currentUser, post)
}
