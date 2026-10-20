import { DEFAULT_SAVED_LIST_SORT } from "./postListFilters"

export type PostSortField = "date" | "comments" | "likes" | "saves" | "saved"

export type PostSortDirection = "asc" | "desc"

export const POST_SORT_FIELD_LABELS: Record<PostSortField, string> = {
	date: "Date",
	comments: "Comments",
	likes: "Likes",
	saves: "Bookmarks",
	saved: "Date saved",
}

export function getPostSortFields(defaultSort: string): PostSortField[] {
	if (defaultSort === DEFAULT_SAVED_LIST_SORT) {
		return ["saved", "date", "comments", "likes", "saves"]
	}

	return ["date", "comments", "likes", "saves"]
}

export function parsePostSort(
	sort: string,
	orderParam: string | null = null,
): { field: PostSortField; direction: PostSortDirection } {
	if (sort === "oldest") {
		return { field: "date", direction: "asc" }
	}

	if (sort === "newest") {
		return { field: "date", direction: "desc" }
	}

	if (sort === "saved_at") {
		return { field: "saved", direction: orderParam === "asc" ? "asc" : "desc" }
	}

	if (sort === "comments" || sort === "likes" || sort === "saves") {
		return { field: sort, direction: orderParam === "asc" ? "asc" : "desc" }
	}

	return { field: "date", direction: "desc" }
}

export function encodePostSort(field: PostSortField, direction: PostSortDirection): string {
	if (field === "date") {
		return direction === "asc" ? "oldest" : "newest"
	}

	if (field === "saved") {
		return "saved_at"
	}

	return field
}

export function applyPostSortToParams(
	params: URLSearchParams,
	field: PostSortField,
	direction: PostSortDirection,
): void {
	params.set("sort", encodePostSort(field, direction))

	if (field === "date") {
		params.delete("order")
		return
	}

	if (direction === "asc") {
		params.set("order", "asc")
	} else {
		params.delete("order")
	}
}

/** Combined labels for mobile sort menu (field + direction). */
export const MOBILE_SORT_LABELS: Record<string, string> = {
	saved_at: "Date saved (newest first)",
	newest: "Date (newest to latest)",
	oldest: "Date (latest to newest)",
	comments: "Comments",
	likes: "Likes",
	saves: "Bookmarks",
}

export function getMobileSortOptions(defaultSort: string): string[] {
	if (defaultSort === DEFAULT_SAVED_LIST_SORT) {
		return ["saved_at", "newest", "oldest", "comments", "likes", "saves"]
	}

	return ["newest", "oldest", "comments", "likes", "saves"]
}

export function getMobileSortLabel(sort: string, fallback: string): string {
	return MOBILE_SORT_LABELS[sort] ?? MOBILE_SORT_LABELS[fallback]
}

export function parseSortOrderFromParams(searchParams: URLSearchParams): PostSortDirection {
	return searchParams.get("order") === "asc" ? "asc" : "desc"
}
