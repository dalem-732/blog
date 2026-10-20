import { describe, expect, it } from "vitest"
import { DEFAULT_SAVED_LIST_SORT } from "@/features/posts-filter/lib/postListFilters"
import {
	applyPostSortToParams,
	encodePostSort,
	getMobileSortOptions,
	getPostSortFields,
	parsePostSort,
} from "@/features/posts-filter/lib/postListSort"

describe("postListSort", () => {
	it("parsePostSort maps API sort values to field and direction", () => {
		expect(parsePostSort("newest")).toEqual({ field: "date", direction: "desc" })
		expect(parsePostSort("oldest")).toEqual({ field: "date", direction: "asc" })
		expect(parsePostSort("likes")).toEqual({ field: "likes", direction: "desc" })
		expect(parsePostSort("likes", "asc")).toEqual({ field: "likes", direction: "asc" })
		expect(parsePostSort("saved_at")).toEqual({ field: "saved", direction: "desc" })
		expect(parsePostSort("saved_at", "asc")).toEqual({ field: "saved", direction: "asc" })
	})

	it("encodePostSort maps field and direction back to API sort values", () => {
		expect(encodePostSort("date", "desc")).toBe("newest")
		expect(encodePostSort("date", "asc")).toBe("oldest")
		expect(encodePostSort("likes", "desc")).toBe("likes")
		expect(encodePostSort("saved", "desc")).toBe("saved_at")
	})

	it("applyPostSortToParams writes order for count and saved sorts", () => {
		const params = new URLSearchParams()
		applyPostSortToParams(params, "likes", "asc")
		expect(params.get("sort")).toBe("likes")
		expect(params.get("order")).toBe("asc")

		applyPostSortToParams(params, "date", "asc")
		expect(params.get("sort")).toBe("oldest")
		expect(params.get("order")).toBeNull()
	})

	it("getPostSortFields includes saved field for saved lists", () => {
		expect(getPostSortFields(DEFAULT_SAVED_LIST_SORT)).toEqual([
			"saved",
			"date",
			"comments",
			"likes",
			"saves",
		])
		expect(getPostSortFields("newest")).toEqual(["date", "comments", "likes", "saves"])
	})

	it("getMobileSortOptions keeps combined date variants for mobile menu", () => {
		expect(getMobileSortOptions("newest")).toEqual([
			"newest",
			"oldest",
			"comments",
			"likes",
			"saves",
		])
	})
})
