export type PostListDateField = "published" | "updated"

export type PostListFilters = {
	search: string
	sort: string
	sortOrder: "asc" | "desc"
	popular: boolean
	dateFrom: string
	dateTo: string
}

export const DEFAULT_POST_LIST_SORT = "newest"
export const DEFAULT_SAVED_LIST_SORT = "saved_at"

export type ParsePostListFiltersOptions = {
	defaultSort?: string
}

export function normalizeDateRange(dateFrom: string, dateTo: string): { dateFrom: string; dateTo: string } {
	if (!dateFrom || !dateTo || dateFrom <= dateTo) {
		return { dateFrom, dateTo }
	}

	return { dateFrom: dateTo, dateTo: dateFrom }
}

export function applyNormalizedDateRangeToParams(
	params: URLSearchParams,
	dateField: PostListDateField,
): boolean {
	const fromKey = dateField === "published" ? "published_from" : "updated_from"
	const toKey = dateField === "published" ? "published_to" : "updated_to"
	const { dateFrom, dateTo } = normalizeDateRange(
		params.get(fromKey) || "",
		params.get(toKey) || "",
	)
	const currentFrom = params.get(fromKey) || ""
	const currentTo = params.get(toKey) || ""

	if (currentFrom === dateFrom && currentTo === dateTo) {
		return false
	}

	if (dateFrom) {
		params.set(fromKey, dateFrom)
	} else {
		params.delete(fromKey)
	}
	if (dateTo) {
		params.set(toKey, dateTo)
	} else {
		params.delete(toKey)
	}

	return true
}

export function parsePostListFilters(
	searchParams: URLSearchParams,
	dateField: PostListDateField,
	options: ParsePostListFiltersOptions = {},
): PostListFilters {
	const dateFromKey = dateField === "published" ? "published_from" : "updated_from"
	const dateToKey = dateField === "published" ? "published_to" : "updated_to"
	const defaultSort = options.defaultSort ?? DEFAULT_POST_LIST_SORT

	return {
		search: searchParams.get("search") || "",
		sort: searchParams.get("sort") || defaultSort,
		sortOrder: searchParams.get("order") === "asc" ? "asc" : "desc",
		popular: searchParams.get("popular") === "true",
		dateFrom: searchParams.get(dateFromKey) || "",
		dateTo: searchParams.get(dateToKey) || "",
	}
}

export function buildPostListFilterKey(
	filters: PostListFilters,
	dateField: PostListDateField,
): string {
	return [
		filters.search,
		filters.sort,
		filters.sortOrder,
		filters.popular ? "1" : "0",
		dateField,
		filters.dateFrom,
		filters.dateTo,
	].join("|")
}

export function hasActivePostListFilters(filters: PostListFilters): boolean {
	return Boolean(
		filters.search.trim()
		|| filters.popular
		|| filters.dateFrom
		|| filters.dateTo,
	)
}

export function clearPostListFiltersFromParams(params: URLSearchParams): void {
	params.delete("search")
	params.delete("popular")
	params.delete("published_from")
	params.delete("published_to")
	params.delete("updated_from")
	params.delete("updated_to")
}

export type PostListApiParams = {
	skip: number
	limit: number
	search?: string
	sort?: string
	order?: "asc" | "desc"
	popular?: boolean
	published_from?: string
	published_to?: string
	updated_from?: string
	updated_to?: string
}

export function toPostListApiParams(
	filters: PostListFilters,
	dateField: PostListDateField,
	pagination: { skip: number; limit: number },
): PostListApiParams {
	const params: PostListApiParams = {
		skip: pagination.skip,
		limit: pagination.limit,
	}

	if (filters.search.trim()) {
		params.search = filters.search.trim()
	}
	if (filters.sort) {
		params.sort = filters.sort
	}
	if (filters.sortOrder === "asc" && filters.sort !== "newest" && filters.sort !== "oldest") {
		params.order = "asc"
	}
	if (filters.popular) {
		params.popular = true
	}

	const fromKey = dateField === "published" ? "published_from" : "updated_from"
	const toKey = dateField === "published" ? "published_to" : "updated_to"
	const { dateFrom, dateTo } = normalizeDateRange(filters.dateFrom, filters.dateTo)
	if (dateFrom) {
		params[fromKey] = dateFrom
	}
	if (dateTo) {
		params[toKey] = dateTo
	}

	return params
}

export function clearIncompatibleDateParams(
	searchParams: URLSearchParams,
	dateField: PostListDateField,
): URLSearchParams {
	const next = new URLSearchParams(searchParams)
	if (dateField === "published") {
		next.delete("updated_from")
		next.delete("updated_to")
	} else {
		next.delete("published_from")
		next.delete("published_to")
	}
	return next
}
