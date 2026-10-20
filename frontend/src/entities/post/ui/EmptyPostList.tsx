import { setIsOpenModal, setPendingRedirectPath } from "@/features/auth/model/slice"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { Button } from "@/shared/button"
import { useNavigate } from "react-router"

type EmptyPostListProps = {
	title?: string
	description?: string
	showCreateButton?: boolean
}

export const EmptyPostList = ({
	title = "No posts yet",
	description = "Start sharing your thoughts and ideas. Create your first post to get started.",
	showCreateButton = true,
}: EmptyPostListProps) => {
	const { isAuth } = useAppSelector((state) => state.auth)
	const dispatch = useAppDispatch()
	const navigate = useNavigate()

	const handleCreateClick = () => {
		if (isAuth) {
			navigate("/posts/new")
		} else {
			dispatch(setPendingRedirectPath("/posts/new"))
			dispatch(setIsOpenModal(true))
		}
	}

	return (
		<div
			className={
				"pt-25 pb-25 flex flex-col gap-6 justify-center "
				+ "items-center text-center h-full"
			}
		>
			<div className="flex flex-col gap-3 text-text-primary max-w-121">
				<h2 className="text-2xl font-secondary font-normal md:text-3xl lg:text-4xl">{title}</h2>
				<p className="md:text-tablet-medium lg:text-lg">{description}</p>
			</div>
			{showCreateButton && (
				<Button onClick={() => handleCreateClick()} size="big" padding="medium">
					Create your first posts
				</Button>
			)}
		</div>
	)
}