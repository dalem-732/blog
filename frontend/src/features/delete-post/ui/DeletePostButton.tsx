import type { IPostShort } from "@/entities/post"
import { deletePost } from "@/entities/post/model/actions"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { Button } from "@/shared/button"
import { canDeletePost } from "@/entities/user"
import { mapDeletePostApiError } from "@/features/delete-post/lib/map-delete-post-api-error"

interface IDeletePostButton {
	post: IPostShort
	onClose: () => void
	onError: (message: string) => void
	onSuccess?: () => void
}

const DeletePostButton = ({ post, onClose, onError, onSuccess }: IDeletePostButton) => {
	const dispatch = useAppDispatch()
	const currentUser = useAppSelector((state) => state.user.user)
	const hasDeletePermission = canDeletePost(currentUser, post)

	const onDelete = async (id: string) => {
		if (!hasDeletePermission) {
			onError("You are not allowed to delete this post.")
			return
		}

		try {
			await dispatch(deletePost({ id })).unwrap()
			onSuccess?.()
			onClose()
		} catch (error) {
			onError(typeof error === "string" ? error : mapDeletePostApiError(error))
		}
	}

	return (
		<Button onClick={() => onDelete(post.id)} variant="secondary">
			Delete
		</Button>
	)
}

export default DeletePostButton
