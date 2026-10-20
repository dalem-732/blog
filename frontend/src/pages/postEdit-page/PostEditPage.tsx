import { useEffect } from "react"
import { useNavigate, useParams } from "react-router"
import { PostForm } from "@/widgets/post-form/PostForm"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { clearEditPost, fetchPostById } from "@/entities/post"
import { canEditPost } from "@/entities/user"
import { Spinner } from "@/shared/spinner"

const postEditContentClassName
	= "flex flex-col gap-4 p-4 w-full border-border-gray rounded-lg shadow-soft "
	+ "overflow-x-hidden text-text-primary font-normal text-lg"

const PostEditPage = () => {
	const { id } = useParams()
	const dispatch = useAppDispatch()
	const navigate = useNavigate()
	const { editPost, editPostError } = useAppSelector((state) => state.post)
	const { user: currentUser, isLoading: userLoading } = useAppSelector((state) => state.user)
	const isAuth = useAppSelector((state) => state.auth.isAuth)

	const postItem = editPost?.id === id ? editPost : null
	const isResolvingPost = Boolean(id && !postItem && !editPostError)
	const loadError = id && editPostError && !postItem ? editPostError : null

	useEffect(() => {
		if (!id) {
			dispatch(clearEditPost())
			return
		}

		if (editPost?.id !== id) {
			dispatch(clearEditPost())
		}

		dispatch(fetchPostById(id))
		// editPost — только для решения, сбрасывать ли кэш при смене id; не триггер повторный fetch.
		// eslint-disable-next-line react-hooks/exhaustive-deps -- id
	}, [dispatch, id])

	const hasEditPermission = id && postItem && currentUser ? canEditPost(currentUser, postItem) : false

	if (!id) {
		return (
			<div className="flex gap-9 p-4 bg-background w-full min-w-0">
				<div className={postEditContentClassName}>
					<PostForm />
				</div>
			</div>
		)
	}

	if (isResolvingPost || (isAuth && userLoading && !currentUser && !loadError)) {
		return (
			<div className="flex gap-9 p-4 bg-background w-full min-w-0">
				<div className={postEditContentClassName}>
					<div className="flex justify-center py-20">
						<Spinner size={40} />
					</div>
				</div>
			</div>
		)
	}

	if (isAuth && !currentUser && !userLoading && !loadError) {
		return (
			<div className="flex gap-9 p-4 bg-background w-full min-w-0">
				<div className={postEditContentClassName}>
					<div className="py-20 text-center text-text-secondary">
						Unable to verify your access rights. Please try again.
					</div>
					<div className="text-center">
						<button type="button" onClick={() => navigate(-1)} className="text-primary underline">
							Go back
						</button>
					</div>
				</div>
			</div>
		)
	}

	if (loadError) {
		return (
			<div className="flex gap-9 p-4 bg-background w-full min-w-0">
				<div className={postEditContentClassName}>
					<PostForm />
				</div>
			</div>
		)
	}

	if (!postItem) {
		return (
			<div className="flex gap-9 p-4 bg-background w-full min-w-0">
				<div className={postEditContentClassName}>
					<div className="py-20 text-center text-text-secondary">Post not found</div>
				</div>
			</div>
		)
	}

	if (!hasEditPermission) {
		return (
			<div className="flex gap-9 p-4 bg-background w-full min-w-0">
				<div className={postEditContentClassName}>
					<div className="py-20 text-center text-text-secondary">
						You are not allowed to edit this post.
					</div>
					<div className="text-center">
						<button type="button" onClick={() => navigate(-1)} className="text-primary underline">
							Back
						</button>
					</div>
				</div>
			</div>
		)
	}

	return (
		<div className="flex gap-9 p-4 bg-background w-full min-w-0">
			<div className={postEditContentClassName}>
				<PostForm />
			</div>
		</div>
	)
}

export default PostEditPage