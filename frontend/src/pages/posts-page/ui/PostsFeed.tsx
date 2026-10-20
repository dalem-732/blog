import { useEffect, useState, type ReactNode } from "react"
import { useSearchParams } from "react-router"
import { fetchPosts } from "@/entities/post"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { LoadErrorState } from "@/shared/server-error"
import { PostsList } from "@/widgets/profile-posts/ui/PostsList"
import { POSTS_LIST_SECTION_CLASS } from "@/widgets/profile-posts/ui/ProfilePosts"
import { Pagination } from "@/shared/pagination/Pagination"
import { Spinner } from "@/shared/spinner"
import {
	buildPostListFilterKey,
	parsePostListFilters,
	toPostListApiParams,
} from "@/features/posts-filter/lib/postListFilters"

export const FEED_POSTS_PER_PAGE = 20

export const PostsFeed = () => {
	const dispatch = useAppDispatch()
	const [searchParams] = useSearchParams()
	const { posts, feedTotal, isLoading, error } = useAppSelector((state) => state.post)
	const isAuth = useAppSelector((state) => state.auth.isAuth)

	const filters = parsePostListFilters(searchParams, "published")
	const filterKey = buildPostListFilterKey(filters, "published")
	const [pageByContext, setPageByContext] = useState({ filterKey, page: 1 })
	const currentPage
		= pageByContext.filterKey === filterKey ? pageByContext.page : 1
	const skip = (currentPage - 1) * FEED_POSTS_PER_PAGE
	const totalPages = Math.max(1, Math.ceil(feedTotal / FEED_POSTS_PER_PAGE))

	useEffect(() => {
		const currentFilters = parsePostListFilters(searchParams, "published")
		const params = toPostListApiParams(currentFilters, "published", {
			skip,
			limit: FEED_POSTS_PER_PAGE,
		})
		dispatch(fetchPosts(params))
	}, [dispatch, searchParams, skip, isAuth])

	const handlePageChange = (page: number) => {
		setPageByContext({ filterKey, page })
		window.scrollTo({ top: 400, behavior: "smooth" })
	}

	const handleRetry = () => {
		dispatch(fetchPosts(toPostListApiParams(filters, "published", {
			skip,
			limit: FEED_POSTS_PER_PAGE,
		})))
	}

	let feedContent: ReactNode
	if (isLoading && posts.length === 0) {
		feedContent = (
			<div className="flex items-center justify-center w-full pt-25 pb-25">
				<Spinner size={40} />
			</div>
		)
	} else if (error && posts.length === 0) {
		feedContent = (
			<div className="w-full pt-4 pb-4">
				<LoadErrorState message={error} onRetry={handleRetry} />
			</div>
		)
	} else {
		feedContent = (
			<>
				<PostsList />
				{totalPages > 1 && (
					<Pagination
						currentPage={currentPage}
						totalPages={totalPages}
						onPageChange={handlePageChange}
					/>
				)}
			</>
		)
	}

	return (
		<div className="flex flex-col p-4 bg-background w-full min-w-0">
			<div className="w-full flex flex-col items-center min-w-0">
				<section className={POSTS_LIST_SECTION_CLASS}>{feedContent}</section>
			</div>
		</div>
	)
}