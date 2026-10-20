import { useCallback, useEffect, useRef, useState } from "react"
import { useNavigate, useParams } from "react-router"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { clearEditPost, fetchPostById } from "@/entities/post"
import { Post } from "@/entities/post/ui/Post"
import { canEditPost, canDeletePost } from "@/entities/user"
import { LoadErrorState, ServerErrorState } from "@/shared/server-error"
import { useUserChat } from "@/entities/user-chat"
import { LiveChatPanel, mockChatMessages } from "@/features/live-chat"
import { Button } from "@/shared/button"
import { PageTitleBar } from "@/shared/page-title-bar"
import { Spinner } from "@/shared/spinner"

const useChatMock = import.meta.env.VITE_USE_CHAT_MOCK === "true"

const PostPage = () => {
	const { id } = useParams<{ id: string }>()
	const dispatch = useAppDispatch()
	const navigate = useNavigate()
	const chatRef = useRef<HTMLDivElement>(null)
	const pendingDesktopScrollRef = useRef(false)
	const [isMobileChatOpen, setIsMobileChatOpen] = useState(false)
	const [isDesktopChatOpen, setIsDesktopChatOpen] = useState(true)
	const [prevPostId, setPrevPostId] = useState(id)
	const { editPost, editPostError, editPostErrorStatus } = useAppSelector((state) => state.post)
	const isAuth = useAppSelector((state) => state.auth.isAuth)
	const currentUser = useAppSelector((state) => state.user.user)
	const chat = useUserChat({
		postId: id ?? "",
		isAuth,
		currentUserId: currentUser?.id ?? null,
		currentUsername: currentUser?.username ?? null,
		currentUserAvatar: currentUser?.avatar_url ?? null,
		useMock: useChatMock,
		mockSeed: mockChatMessages,
	})
	const post = editPost?.id === id ? editPost : null
	const canEdit = post ? canEditPost(currentUser, post) : false
	const canDelete = post ? canDeletePost(currentUser, post) : false
	const showPostActionsMenu = isAuth && (canEdit || canDelete)

	useEffect(() => {
		if (!id) {
			return
		}

		if (editPost?.id !== id) {
			dispatch(clearEditPost())
		}
		dispatch(fetchPostById(id))
		// eslint-disable-next-line react-hooks/exhaustive-deps -- id
	}, [dispatch, id])

	useEffect(() => {
		if (!isMobileChatOpen) {
			return
		}

		const previousOverflow = document.body.style.overflow
		document.body.style.overflow = "hidden"

		return () => {
			document.body.style.overflow = previousOverflow
		}
	}, [isMobileChatOpen])

	useEffect(() => {
		if (!isDesktopChatOpen || !pendingDesktopScrollRef.current) {
			return
		}

		pendingDesktopScrollRef.current = false
		chatRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
	}, [isDesktopChatOpen])

	const handleCloseChat = useCallback(() => {
		if (window.matchMedia("(min-width: 768px)").matches) {
			setIsDesktopChatOpen(false)
			return
		}

		setIsMobileChatOpen(false)
	}, [])

	const openChat = useCallback(() => {
		const isDesktop = window.matchMedia("(min-width: 768px)").matches

		if (isDesktop) {
			if (!isDesktopChatOpen) {
				pendingDesktopScrollRef.current = true
				setIsDesktopChatOpen(true)
				return
			}

			chatRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
			return
		}

		setIsMobileChatOpen(true)
	}, [isDesktopChatOpen])

	// Сброс состояния чат-панели при переходе к другому посту.
	// "Adjust state during render" вместо setState в эффекте
	// (react-hooks/set-state-in-effect): React сразу перерендерит с новым
	// состоянием, без каскада эффектов. prevPostId обновляется в этом же
	// проходе, поэтому зацикливания нет.
	if (id !== prevPostId) {
		setPrevPostId(id)
		setIsMobileChatOpen(false)
		setIsDesktopChatOpen(true)
	}

	if (!id) {
		return <div className="p-4">Invalid post ID</div>
	}

	if (!post) {
		if (editPostError) {
			if (editPostErrorStatus === 404) {
				return (
					<div className="flex flex-col justify-center w-full pt-4 pb-4" data-testid="post-page">
						<div className="text-center">
							<h1 className="text-4xl font-secondary">404</h1>
							<p className="text-text-secondary">Post not found</p>
							<Button onClick={() => navigate(-1)} variant="secondary" styles="mt-4">
								Go back
							</Button>
						</div>
					</div>
				)
			}
			if (editPostErrorStatus === 500) {
				return <ServerErrorState onRetry={() => dispatch(fetchPostById(id))} />
			}
			return <LoadErrorState message={editPostError} onRetry={() => dispatch(fetchPostById(id))} />
		}

		return (
			<div
				data-testid="post-page"
				className={
					"flex items-center justify-center w-full pt-25 pb-25 bg-white "
					+ "rounded-r-lg rounded-b-lg text-text-primary"
				}
			>
				<Spinner size={40} />
			</div>
		)
	}

	const handleDeleteSuccess = () => {
		navigate("/", { replace: true })
	}

	return (
		<div className="flex flex-col gap-9 p-4 bg-background w-full min-w-0" data-testid="post-page">
			<PageTitleBar
				leftContent={(
					<Button variant="secondary" size="small" onClick={() => navigate(-1)}>
						← Back
					</Button>
				)}
			/>
			<div className="flex flex-col md:flex-row gap-6 w-full min-w-0">
				<div className="flex-1 min-w-0">
					<Post
						post={post}
						variant="detail"
						detailContent={post.content}
						showDropdownMenu={showPostActionsMenu}
						onDiscussClick={openChat}
						onDeleteSuccess={handleDeleteSuccess}
					/>
				</div>
				{isDesktopChatOpen && (
					<div
						ref={chatRef}
						className={
							"hidden md:block w-full md:w-1/3 shrink-0 min-w-0 "
							+ "md:h-[599px] md:max-h-[calc(100vh-2rem)] md:sticky md:top-4 md:self-start"
						}
					>
						<LiveChatPanel postId={post.id} chat={chat} onClose={handleCloseChat} />
					</div>
				)}
			</div>

			{isMobileChatOpen && (
				<div
					className="fixed inset-0 z-40 md:hidden"
					role="dialog"
					aria-modal="true"
					aria-label="Live Chat"
					data-testid="mobile-chat-overlay"
				>
					<button
						type="button"
						aria-label="Close chat backdrop"
						className="absolute inset-0 border-0 bg-black/20 p-0 cursor-default"
						onClick={handleCloseChat}
					/>
					<div
						className={
							"absolute inset-x-0 bottom-0 z-10 flex flex-col min-h-0 "
							+ "h-[665px] max-h-[100dvh] overflow-hidden rounded-t-2xl"
						}
					>
						<LiveChatPanel postId={post.id} chat={chat} onClose={handleCloseChat} />
					</div>
				</div>
			)}
		</div>
	)
}

export default PostPage
