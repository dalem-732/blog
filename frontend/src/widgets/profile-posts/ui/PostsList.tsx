import { Post } from "@/entities/post/ui/Post"
import type { IPostShort } from "@/entities/post/model/types" 
import { PROFILE_POSTS_PANEL_CLASS, type TypeTabState } from "./ProfilePosts"
import { useAppSelector } from "@/hooks/redux"
import { EmptyPostList } from "@/entities/post/ui/EmptyPostList"
import { useSearchParams } from "react-router"
import type { ReactNode } from "react"
import { PostFilters } from "@/features/posts-filter/ui/PostFilters"
import {
	hasActivePostListFilters,
	parsePostListFilters,
	DEFAULT_SAVED_LIST_SORT,
} from "@/features/posts-filter/lib/postListFilters"
import clsx from "clsx"

type PostsListProps = {
	activeTab?: TypeTabState
	posts?: IPostShort[]
	variant?: "feed" | "profile" | "saved"
}

export const PostsList = ({ activeTab, posts: postsFromProps, variant }: PostsListProps) => {
	const [searchParams] = useSearchParams()
	const { posts: postsFromStore } = useAppSelector((state) => state.post)

	const resolvedVariant = variant ?? (postsFromProps === undefined ? "feed" : "profile")
	const isProfileList = resolvedVariant === "profile"
	const isSavedList = resolvedVariant === "saved"
	const dateField = activeTab === "drafts" ? "updated" : "published"
	const defaultSort = isSavedList ? DEFAULT_SAVED_LIST_SORT : undefined
	const filters = parsePostListFilters(searchParams, dateField, { defaultSort })
	const posts = postsFromProps ?? postsFromStore
	const hasActiveFilters = hasActivePostListFilters(filters)
	const isPostsEmpty = posts.length === 0

	const wrapProfilePanel = (content: ReactNode) =>
		isProfileList ? <div className={clsx("w-full", PROFILE_POSTS_PANEL_CLASS)}>{content}</div> : content

	if (!hasActiveFilters && isPostsEmpty && resolvedVariant === "feed") {
		return (
			<div className="w-full">
				<EmptyPostList />
			</div>
		)
	}

	if (!hasActiveFilters && isPostsEmpty && isSavedList) {
		return (
			<div className="w-full pt-4 pb-4">
				<EmptyPostList
					title="No saved posts yet"
					description="When you save posts, they will appear here."
					showCreateButton={false}
				/>
			</div>
		)
	}

	if (!hasActiveFilters && isPostsEmpty && activeTab) {
		if (activeTab === "drafts") {
			return wrapProfilePanel(
				<EmptyPostList
					title="No drafts yet"
					description="Start writing your thoughts and ideas. Your drafts will appear here."
				/>,
			)
		}

		return wrapProfilePanel(
			<EmptyPostList
				title="No posts yet"
				description="Start sharing your thoughts and ideas. Create your first post to get started."
			/>,
		)
	}

	const renderListContent = () => {
		if (isPostsEmpty) {
			return (
				<EmptyPostList
					title="Nothing found for your search"
					description="Try a different keyword or clear the search field."
					showCreateButton={false}
				/>
			)
		}

		return posts.map((post: IPostShort) => ( 
			<Post
				key={post.id}
				post={post}
				inProfile={isProfileList}
				showDropdownMenu={resolvedVariant === "feed" || isSavedList}
				isDraft={activeTab === "drafts"} // <-- исправлено: передаём isDraft
			/>
		))
	}

	return (
		<div
			className={clsx(
				"pt-4 pb-4 w-full flex flex-col gap-8",
				isProfileList && PROFILE_POSTS_PANEL_CLASS,
			)}
		>
			<PostFilters
				className={isProfileList ? "px-4" : undefined}
				dateField={dateField}
				defaultSort={defaultSort}
			/>
			{renderListContent()}
		</div>
	)
}