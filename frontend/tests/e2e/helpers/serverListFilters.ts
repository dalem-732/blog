import type { URL } from "node:url"

export type ServerListFiltersOptions = {
	dateField?: "published" | "updated"
}

export function applyServerListFilters(
	posts: Array<Record<string, unknown>>,
	url: URL,
	options: ServerListFiltersOptions = {}
): Array<Record<string, unknown>> {
	const searchParams = url.searchParams
	const search = searchParams.get("search")?.toLowerCase() || ""
	const sort = searchParams.get("sort")
	const order = searchParams.get("order")
	const popular = searchParams.get("popular") === "true"
	const dateField = options.dateField || "published"
	const fromKey = dateField === "published" ? "published_from" : "updated_from"
	const toKey = dateField === "published" ? "published_to" : "updated_to"
	const dateFrom = searchParams.get(fromKey)
	const dateTo = searchParams.get(toKey)

	let filtered = [...posts]

	if (search) {
		filtered = filtered.filter((post) =>
			(post.title as string)?.toLowerCase().includes(search)
			|| (post.preview as string)?.toLowerCase().includes(search)
			|| (post.author_username as string)?.toLowerCase().includes(search)
		)
	}

	if (dateFrom || dateTo) {
		filtered = filtered.filter((post) => {
			const dateFieldKey = dateField === "published" ? "published_at" : "updated_at"
			const postDate = new Date(post[dateFieldKey] as string)
			const from = dateFrom ? new Date(dateFrom) : null
			const to = dateTo ? new Date(dateTo) : null
			if (from && postDate < from) return false
			if (to) {
				const toDate = new Date(to)
				toDate.setHours(23, 59, 59, 999)
				if (postDate > toDate) return false
			}
			return true
		})
	}

	if (popular) {
		filtered = filtered.filter(
			(post) => (post.likes_count as number) > 0 || (post.comments_count as number) > 0
		)
	}

	if (sort) {
		filtered.sort((a, b) => {
			let aVal: number = 0
			let bVal: number = 0
			const isAsc = order === "asc"

			if (sort === "likes") {
				aVal = (a.likes_count as number) || 0
				bVal = (b.likes_count as number) || 0
			} else if (sort === "comments") {
				aVal = (a.comments_count as number) || 0
				bVal = (b.comments_count as number) || 0
			} else if (sort === "saves") {
				aVal = (a.saves_count as number) || 0
				bVal = (b.saves_count as number) || 0
			} else if (sort === "newest" || sort === "date") {
				aVal = new Date(a.published_at as string).getTime()
				bVal = new Date(b.published_at as string).getTime()
			} else if (sort === "oldest") {
				aVal = new Date(a.published_at as string).getTime()
				bVal = new Date(b.published_at as string).getTime()
				return aVal - bVal
			} else if (sort === "saved_at") {
				
				const aSaved = (a.saved_at as string) ?? a.published_at
				const bSaved = (b.saved_at as string) ?? b.published_at
				aVal = new Date(aSaved as string).getTime()
				bVal = new Date(bSaved as string).getTime()
				
				return isAsc ? aVal - bVal : bVal - aVal
			} else {
				return 0
			}


			if (isAsc) {
				return aVal > bVal ? 1 : -1
			} else {
				return aVal < bVal ? 1 : -1
			}
		})
	}

	return filtered
}