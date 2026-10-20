// src/widgets/profile-posts/ui/ProfilePosts.tsx
import { useEffect, useState, type ReactNode } from "react"
import clsx from "clsx"
import { useSearchParams } from "react-router"
import { PostsList } from "./PostsList"
import { PostsTab } from "./PostsTab"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { fetchUserDrafts, fetchUserPosts } from "@/entities/post"
import { LoadErrorState } from "@/shared/server-error"
import { Pagination } from "@/shared/pagination/Pagination"
import { Spinner } from "@/shared/spinner"
import {
	buildPostListFilterKey,
	parsePostListFilters,
	toPostListApiParams,
	type PostListDateField,
} from "@/features/posts-filter/lib/postListFilters"

export type TypeTabState = "my" | "drafts"

export const POSTS_LIST_SECTION_CLASS = "max-w-229.5 w-full"

export const PROFILE_POSTS_PANEL_CLASS = "bg-white rounded-r-lg rounded-b-lg"

export const POSTS_PER_PAGE = 10

export const ProfilePosts = () => {
	const dispatch = useAppDispatch()
	const [searchParams, setSearchParams] = useSearchParams()
	const activeTab: TypeTabState = searchParams.get("tab") === "drafts" ? "drafts" : "my"
	const { profilePosts, profileTotal, profileIsLoading, profileError } = useAppSelector(
		(state) => state.post
	)
	const { user } = useAppSelector((state) => state.user)

	const dateField: PostListDateField = activeTab === "drafts" ? "updated" : "published"
	const filters = parsePostListFilters(searchParams, dateField)
	const filterKey = `${activeTab}|${buildPostListFilterKey(filters, dateField)}`

	const [pageByContext, setPageByContext] = useState({ filterKey, page: 1 })
	const requestedPage = pageByContext.filterKey === filterKey ? pageByContext.page : 1
	const totalPages = Math.max(1, Math.ceil(profileTotal / POSTS_PER_PAGE))
	const currentPage = Math.min(requestedPage, totalPages)
	const skip = (currentPage - 1) * POSTS_PER_PAGE

	// ✅ Фикс ESLint: комментарий должен быть непосредственно перед вызовом setState
	useEffect(() => {
		if (pageByContext.filterKey === filterKey && pageByContext.page !== currentPage) {
			// eslint-disable-next-line react-hooks/set-state-in-effect
			setPageByContext({ filterKey, page: currentPage })
		}
	}, [filterKey, pageByContext.filterKey, pageByContext.page, currentPage])

	const loadProfilePage = () => {
		const params = toPostListApiParams(filters, dateField, {
			skip,
			limit: POSTS_PER_PAGE,
		})

		if (activeTab === "my") {
			dispatch(fetchUserPosts(params))
		} else {
			dispatch(fetchUserDrafts(params))
		}
	}

	useEffect(() => {
		if (!user) return

		loadProfilePage()
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [dispatch, activeTab, filterKey, skip, user, dateField])

	// После удаления поста страница может стать неполной, хотя на сервере
	// есть ещё посты для этой страницы — дозагружаем, чтобы «подтянуть» их.
	useEffect(() => {
		if (!user) return

		const needsRefill = !profileIsLoading
            && profilePosts.length < POSTS_PER_PAGE
            && profileTotal > skip + profilePosts.length

		if (needsRefill) {
			loadProfilePage()
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [profileIsLoading, profilePosts.length, profileTotal, skip, user])

	const handleTabChange = (tab: TypeTabState) => {
		setPageByContext({
			filterKey: `${tab}|${buildPostListFilterKey(filters, dateField)}`,
			page: 1,
		})
		if (tab === "drafts") {
			setSearchParams({ tab: "drafts" })
		} else {
			setSearchParams({})
		}
	}

	const handlePageChange = (page: number) => {
		setPageByContext({ filterKey, page })
		window.scrollTo({ top: 400, behavior: "smooth" })
	}

	const handleRetry = () => {
		loadProfilePage()
	}

	let postsSection: ReactNode
	if (profileIsLoading && profilePosts.length === 0) {
		postsSection = (
			<div className={clsx("flex items-center justify-center py-12", PROFILE_POSTS_PANEL_CLASS)}>
				<Spinner size={40} />
			</div>
		)
	} else if (profileError && profilePosts.length === 0) {
		postsSection = (
			<div className={clsx("w-full pt-4 pb-4", PROFILE_POSTS_PANEL_CLASS)}>
				<LoadErrorState message={profileError} onRetry={handleRetry} />
			</div>
		)
	} else if (profileTotal > 0 && profilePosts.length === 0) {
		postsSection = (
			<div className={clsx("flex items-center justify-center py-12", PROFILE_POSTS_PANEL_CLASS)}>
				<Spinner size={40} />
			</div>
		)
	} else {
		postsSection = (
			<>
				<PostsList posts={profilePosts} activeTab={activeTab} />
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
		<section className={POSTS_LIST_SECTION_CLASS}>
			<PostsTab activeTab={activeTab} setActiveTab={handleTabChange} />
			{postsSection}
		</section>
	)
}
