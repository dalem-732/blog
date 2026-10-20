import { useEffect, useState, type ReactNode } from "react"
import { useNavigate, useSearchParams } from "react-router"
import { fetchSavedPosts } from "@/entities/post"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { Button } from "@/shared/button"
import { PageTitleBar } from "@/shared/page-title-bar"
import { LoadErrorState } from "@/shared/server-error"
import { POSTS_LIST_SECTION_CLASS } from "@/widgets/profile-posts/ui/ProfilePosts"
import { PostsList } from "@/widgets/profile-posts/ui/PostsList"
import { Pagination } from "@/shared/pagination/Pagination"
import { Spinner } from "@/shared/spinner"
import {
	buildPostListFilterKey,
	DEFAULT_SAVED_LIST_SORT,
	parsePostListFilters,
	toPostListApiParams,
} from "@/features/posts-filter/lib/postListFilters"

export const SAVED_POSTS_PER_PAGE = 20

function SavedPage() {
	const dispatch = useAppDispatch()
	const navigate = useNavigate()
	const [searchParams] = useSearchParams()
	const { savedPosts, savedTotal, savedIsLoading, savedError } = useAppSelector((state) => state.post)

	const filters = parsePostListFilters(searchParams, "published", {
		defaultSort: DEFAULT_SAVED_LIST_SORT,
	})
	const filterKey = buildPostListFilterKey(filters, "published")
	const [pageByContext, setPageByContext] = useState({ filterKey, page: 1 })
	const requestedPage
		= pageByContext.filterKey === filterKey ? pageByContext.page : 1
	const totalPages = Math.max(1, Math.ceil(savedTotal / SAVED_POSTS_PER_PAGE))
	const currentPage = Math.min(requestedPage, totalPages)
	const skip = (currentPage - 1) * SAVED_POSTS_PER_PAGE

	const loadSavedPage = (pageSkip: number) => {
		dispatch(fetchSavedPosts(toPostListApiParams(filters, "published", {
			skip: pageSkip,
			limit: SAVED_POSTS_PER_PAGE,
		})))
	}

	useEffect(() => {
		if (pageByContext.filterKey === filterKey && pageByContext.page !== currentPage) {
			// eslint-disable-next-line react-hooks/set-state-in-effect
			setPageByContext({ filterKey, page: currentPage })
		}
	}, [filterKey, pageByContext.filterKey, pageByContext.page, currentPage])

	useEffect(() => {
		loadSavedPage(skip)
		// filterKey encodes filters; filters object is recreated each render
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [dispatch, filterKey, skip])

	const handlePageChange = (page: number) => {
		setPageByContext({ filterKey, page })
		window.scrollTo({ top: 400, behavior: "smooth" })
	}

	const handleRetry = () => {
		loadSavedPage(skip)
	}

	const pageTitle = (
		<PageTitleBar
			mainText="Saved Posts"
			button={(
				<Button size="small" onClick={() => navigate("/")}>
					Close
				</Button>
			)}
		/>
	)

	const savedListLoading = (
		<div
			className="flex items-center justify-center w-full pt-25 pb-25"
		>
			<Spinner size={40} />
		</div>
	)

	let content: ReactNode

	if (savedIsLoading && savedPosts.length === 0) {
		content = savedListLoading
	} else if (savedError && savedPosts.length === 0) {
		content = (
			<div className="w-full pt-4 pb-4">
				<LoadErrorState message={savedError} onRetry={handleRetry} />
			</div>
		)
	} else if (savedTotal > 0 && savedPosts.length === 0) {
		content = savedListLoading
	} else {
		content = (
			<>
				<PostsList variant="saved" posts={savedPosts} />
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
		<div className="flex flex-col gap-4 p-4 bg-background w-full min-w-0">
			{pageTitle}
			<div className="w-full flex flex-col items-center min-w-0">
				<section className={POSTS_LIST_SECTION_CLASS}>{content}</section>
			</div>
		</div>
	)
}

export default SavedPage