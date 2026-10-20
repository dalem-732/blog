// src/entities/post/ui/Post.tsx
import {
	AddToSavedIcon,
	CommentIcon,
	EditIcon,
	EditPencilIcon,
	LikeIcon,
	LikeIconFilled,
	OtherIcon,
	SavedBookmarkFilledIcon,
	ShareIcon,
	TrashIcon,
} from "@/assets/icons"
import { savePost, unsavePost, likePost, unlikePost } from "../model/actions"
import type { IPostShort } from "../model/types"
import { Button } from "@/shared/button"
import clsx from "clsx"
import { Link, useNavigate } from "react-router"
import { DeletePostModal } from "@/features/delete-post/ui/DeletePostModal"
import { sharePost } from "@/features/share-post/lib/sharePost"
import { useEffect, useRef, useState } from "react"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { setIsOpenModal } from "@/features/auth/model/slice"
import { isPostOwner, formatPostDate } from "../model/helpers"
import { getPostActionVisibility } from "../model/postActionVisibility"
import { canEditPost, canDeletePost } from "@/entities/user"
import { stripMarkdownForPreview } from "../model/stripMarkdownForPreview"
import { PostTextWithHashtags } from "./PostTextWithHashtags"
import { PostRichContent } from "./PostRichContent"
import profile from "@/assets/images/profile.png"

type HeaderActionItem = {
	key: string
	icon: React.ReactNode
	showOnMobile: boolean
	onClick?: () => void
	active?: boolean
	activeColor?: string
	disabled?: boolean
}

type FooterActionItem = {
	key: string
	icon: React.ReactNode
	text?: number
	showOnMobile: boolean
	onClick?: () => void
	dataTestId?: string // Добавлено для тестов
}

export const Post = ({
	post,
	inProfile = false,
	variant = "feed",
	detailContent,
	onDiscussClick,
	showDropdownMenu = false,
	onDeleteSuccess,
	isDraft = false,
}: {
	post: IPostShort & { is_published?: boolean }
	inProfile?: boolean
	variant?: "feed" | "detail"
	detailContent?: string
	onDiscussClick?: () => void
	showDropdownMenu?: boolean
	onDeleteSuccess?: () => void
	isDraft?: boolean
}) => {
	const formattedDate = formatPostDate(post.published_at)
	const isDetailPage = variant === "detail"
	const isPublished = post.is_published !== false

	const [isModalOpen, setIsModalOpen] = useState(false)
	const [isDropdownOpen, setIsDropdownOpen] = useState(false)
	const [isLiking, setIsLiking] = useState(false)
	const dropdownRef = useRef<HTMLDivElement>(null)
	const dispatch = useAppDispatch()
	const isAuth = useAppSelector((state) => state.auth.isAuth)
	const currentUser = useAppSelector((state) => state.user.user)
	const isOwner = isPostOwner(currentUser, post)
	const canEdit = canEditPost(currentUser, post)
	const canDelete = canDeletePost(currentUser, post)
	const { showDropdown, showEditInMenu, showDeleteInMenu,
		showEditInFooter, showShareInFooter } = getPostActionVisibility({
		showDropdownMenu,
		inProfile,
		isAuth,
		hasCurrentUser: Boolean(currentUser),
		canEdit,
		canDelete,
		isDetailPage,
		isPublished,
	})
	const isSaved = post.is_saved || false
	const navigate = useNavigate()
	const postPagePath = `/posts/${post.id}`

	const prefetchPostPage = () => {
		void import("@/pages/post-page/PostPage")
	}

	useEffect(() => {
		if (!inProfile && !isDetailPage) {
			prefetchPostPage()
		}
	}, [inProfile, isDetailPage])

	useEffect(() => {
		if (!isDropdownOpen) {
			return
		}

		const handleClickOutside = (event: MouseEvent) => {
			if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
				setIsDropdownOpen(false)
			}
		}
		document.addEventListener("mousedown", handleClickOutside)
		return () => document.removeEventListener("mousedown", handleClickOutside)
	}, [isDropdownOpen])

	const handleEditClick = () => {
		if (!isAuth) {
			dispatch(setIsOpenModal(true))
			return
		}

		if (!canEdit) {
			return
		}

		navigate(`/edit-post/${post.id}`)
	}

	const handleDiscussClick = () => {
		if (!isAuth) {
			navigate(`/posts/${post.id}`)
			return
		}

		if (onDiscussClick) {
			onDiscussClick()
		} else if (!isDetailPage) {
			navigate(`/posts/${post.id}`)
		}
	}

	const handleSaveToggle = () => {
		if (!isAuth) {
			dispatch(setIsOpenModal(true))
			return
		}
		if (isSaved) {
			dispatch(unsavePost(post.id))
		} else {
			dispatch(savePost(post))
		}
	}

	const handleLikeToggle = async () => {
		if (!isAuth) {
			dispatch(setIsOpenModal(true))
			return
		}
		if (isLiking) return
		setIsLiking(true)
		try {
			if (post.is_liked) {
				await dispatch(unlikePost(post.id)).unwrap()
			} else {
				await dispatch(likePost(post.id)).unwrap()
			}
		} catch {
			// Ошибка уже обработана в thunk
		} finally {
			setIsLiking(false)
		}
	}

	const handleShareClick = () => {
		void sharePost({ id: post.id, title: post.title })
	}

	const closeModal = () => {
		setIsModalOpen(false)
	}

	const showEditAction = showEditInFooter

	const likeIcon = post.is_liked ? <LikeIconFilled /> : <LikeIcon />

	const postHeaderAction: HeaderActionItem[] = [
		{
			key: "like",
			icon: likeIcon,
			showOnMobile: true,
			onClick: handleLikeToggle,
			active: post.is_liked || false,
			activeColor: "text-red-600",
			disabled: isLiking,
		},
		{
			key: "saved",
			icon: isSaved ? <SavedBookmarkFilledIcon /> : <AddToSavedIcon />,
			showOnMobile: true,
			onClick: handleSaveToggle,
			active: isSaved,
		},
	]

	const hasCardCover = Boolean(post.image_urls && post.image_urls.length > 0)

	if (!showDropdown && !showDropdownMenu && !isDetailPage) {
		postHeaderAction.push({ key: "other", icon: <OtherIcon />, showOnMobile: false })
	}

	// Исправленный массив действий футера с добавленным dataTestId для комментариев и редактирования
	const postFooterAction: FooterActionItem[] = [
		...(showEditAction
			? [{
				key: "edit", icon: <EditIcon />, showOnMobile: true,
				onClick: handleEditClick, dataTestId: "post-footer-edit-btn"
			}]
			: []),
		{
			key: "comments",
			icon: <CommentIcon />,
			text: post.comments_count,
			showOnMobile: true,
			onClick: handleDiscussClick,
			dataTestId: "post-footer-discuss-btn",
		},
		{
			key: "likes",
			icon: <LikeIcon />,
			text: post.likes_count ?? 0,
			showOnMobile: true,
		},
		...(showShareInFooter
			? [{
				key: "share", icon: <ShareIcon />, showOnMobile: true,
				onClick: handleShareClick, dataTestId: "post-share-btn"
			}]
			: []),
	]

	const cardLink = inProfile && isDraft ? `/edit-post/${post.id}` : postPagePath

	return (
		<>
			<article
				className={clsx(
					"w-full min-w-0 p-4 border-border-gray rounded-lg bg-white overflow-x-hidden flex flex-col gap-4",
					inProfile ? "shadow-card-profile" : "shadow-soft",
				)}
			>
				{(!inProfile || isDetailPage) && (
					<>
						<div className="flex justify-between gap-3 min-w-0">
							<div className="flex items-center gap-3 min-w-0">
								<div className="w-12.5 h-12.5 shrink-0 rounded-full overflow-hidden">
									<img
										className="w-full h-full object-cover"
										src={post.author_avatar || profile}
										alt="Avatar"
									/>
								</div>
								<div className="font-family min-w-0">
									<p
										className={
											"text-text-primary text-sm md:text-tablet-small xl:text-tablet-medium "
											+ "truncate"
										}
									>
										{post.author_username}
									</p>
									<span className="text-text-secondary text-sm">{formattedDate}</span>
								</div>
							</div>
							<div className="flex shrink-0 gap-3 items-center">
								{postHeaderAction.map((item) => {
									const colorClass = item.active
										? item.activeColor || "text-brand"
										: "text-text-primary"
									const itemClass = clsx(
										colorClass,
										item.showOnMobile ? "" : "hidden lg:block",
									)
									return item.onClick
										? (
											<button
												type="button"
												key={item.key}
												data-testid={
													item.key === "saved"
														? "post-save-btn"
														: item.key === "like"
															? "post-like-btn"
															: undefined
												}
												onClick={item.onClick}
												disabled={item.disabled}
												className={clsx(
													itemClass,
													"cursor-pointer",
													item.disabled && "opacity-50 pointer-events-none",
												)}
											>
												{item.icon}
											</button>
										)
										: (
											<div key={item.key} className={itemClass}>
												{item.icon}
											</div>
										)
								})}
								{showDropdown && (
									<div ref={dropdownRef} className="relative shrink-0 text-text-primary">
										<button
											type="button"
											onClick={() => setIsDropdownOpen((prev) => !prev)}
											className="cursor-pointer"
											aria-label="Post actions"
										>
											<OtherIcon />
										</button>
										{isDropdownOpen && (
											<div className="absolute right-0 mt-1 w-36 bg-white border 
                      border-border-gray rounded-md shadow-soft z-10 py-1"
											>
												{showEditInMenu && (
													<button
														type="button"
														onClick={() => {
															setIsDropdownOpen(false)
															handleEditClick()
														}}
														className="block w-full text-left px-4 
                            py-2 text-sm hover:bg-gray-100"
													>
														Edit
													</button>
												)}
												{showDeleteInMenu && (
													<button
														type="button"
														onClick={() => {
															setIsDropdownOpen(false)
															setIsModalOpen(true)
														}}
														className="block w-full text-left px-4 py-2 
                            text-sm text-red-600 hover:bg-gray-100"
													>
														Delete
													</button>
												)}
											</div>
										)}
									</div>
								)}
							</div>
						</div>
						<div className="w-full bg-dividing-line rounded-sm h-px"></div>
					</>
				)}

				{isDetailPage
					? (
						<div className="flex flex-col gap-4">
							<h1 className="break-words font-secondary text-2xl/tight
             text-text-primary md:text-3xl xl:text-4xl"
							>
								{post.title}
							</h1>
							{post.image_urls && post.image_urls.length > 0 && (
								<div className="flex flex-col gap-4">
									{post.image_urls.map((url, idx) => (
										<div key={url} className="w-full aspect-[2/1]
									 overflow-hidden rounded-lg"
										>
											<img
												src={url}
												alt={idx === 0
													? post.title
													: `${post.title} ${idx + 1}`}
												className="w-full h-full object-cover object-center"
											/>
										</div>
									))}
								</div>
							)}
							{detailContent && <PostRichContent content={detailContent} />}
						</div>
					)
					: (
						// Для не-детальной страницы – обёртка в Link (для черновиков в профиле – на редактирование)
						<Link
							to={cardLink}
							className="flex flex-col gap-3 no-underline text-inherit"
							onMouseEnter={inProfile && isDraft ? undefined : prefetchPostPage}
							onFocus={inProfile && isDraft ? undefined : prefetchPostPage}
						>
							<h2 className="break-words font-secondary text-2xl/tight text-text-primary 
            md:text-3xl xl:text-4xl cursor-pointer hover:text-brand transition-colors"
							>
								{post.title}
							</h2>
							<div
								className={clsx(
									"min-h-0",
									hasCardCover
										? "flex flex-col md:flex-row items-start gap-4 pb-4 md:pb-0"
										: "pb-4",
								)}
							>
								<div className={clsx("min-w-0 overflow-hidden", hasCardCover && "md:flex-1")}>
									<p
										className={clsx(
											"m-0 break-words font-family text-base leading-6",
											hasCardCover
												? "line-clamp-4 md:line-clamp-5 md:text-tablet-medium xl:text-lg"
												: "line-clamp-3 md:line-clamp-7 md:text-tablet-medium xl:text-lg",
										)}
									>
										<PostTextWithHashtags
											text={stripMarkdownForPreview(post.preview)}
											linkHashtags={false}
										/>
									</p>
								</div>
								{hasCardCover && (
									<div className="shrink-0 w-full aspect-[2/1] md:w-35
                 md:aspect-square overflow-hidden rounded-lg"
									>
										<img
											src={post.image_urls![0]}
											alt={post.title}
											className="w-full h-full object-cover object-center 
                    transition-transform hover:scale-105 duration-300"
											loading="lazy"
										/>
									</div>
								)}
							</div>
						</Link>
					)}

				<div className="flex justify-between">
					<div className="flex gap-5">
						{postFooterAction.map((item) => {
							const itemClass = `items-center flex gap-2 ${item.showOnMobile ? "" : "hidden lg:flex"}`
							if (item.onClick) {
								if (inProfile && item.key === "edit") {
									return (
										<div key={item.key} className={itemClass}>
											<button type="button" onClick={item.onClick} className="cursor-pointer">
												{item.icon}
											</button>
											{formattedDate && (
												<span
													data-testid="post-published-date"
													className="font-family text-sm/normal text-text-secondary"
												>
													{formattedDate}
												</span>
											)}
										</div>
									)
								}
								return (
									<button
										type="button"
										key={item.key}
										onClick={item.onClick}
										aria-label={
											item.key === "edit"
												? "Edit"
												: item.key === "share"
													? "Share"
													: undefined
										}
										data-testid={item.dataTestId || undefined}
										className={`${itemClass} cursor-pointer`}
									>
										{item.icon}
										{item.text !== undefined && (
											<span className="font-family text-sm/normal text-text-primary">
												{item.text}
											</span>
										)}
									</button>
								)
							}
							return (
								<div key={item.key} className={clsx(itemClass,
									item.key === "likes" && "text-text-primary")}
								>
									{item.icon}
									{item.text !== undefined && (
										<span
											data-testid={item.key === "likes" ? "post-likes-count" : undefined}
											className="font-family text-sm/normal text-text-primary"
										>
											{item.text}
										</span>
									)}
								</div>
							)
						})}
					</div>
					{inProfile
						? (
							isOwner && (
								<>
									<div className="flex shrink-0 items-center gap-2 md:hidden">
										<button
											type="button"
											onClick={handleEditClick}
											aria-label="Edit"
											className="cursor-pointer text-text-primary"
										>
											<EditPencilIcon />
										</button>
										<button
											type="button"
											onClick={() => setIsModalOpen(true)}
											aria-label="Delete"
											className="cursor-pointer text-text-primary"
										>
											<TrashIcon />
										</button>
									</div>
									<div className="hidden md:flex flex-wrap gap-2">
										<Button variant="secondary" size="small" onClick={handleEditClick}>
											Edit
										</Button>
										<Button onClick={() => setIsModalOpen(true)} variant="secondary" size="small">
											Delete
										</Button>
									</div>
								</>
							)
						)
						: (
							!isDetailPage && (
								<div className="hidden lg:block">
									<Button onClick={handleDiscussClick} dataTestId="post-footer-discuss-btn">
										Discuss
									</Button>
								</div>
							)
						)}
				</div>
			</article>
			{isModalOpen && (
				<DeletePostModal post={post} close={closeModal} onDeleteSuccess={onDeleteSuccess} />
			)}
		</>
	)
}