import { describe, expect, it } from "vitest"
import {
	applyNormalizedDateRangeToParams,
	buildPostListFilterKey,
	clearPostListFiltersFromParams,
	DEFAULT_SAVED_LIST_SORT,
	hasActivePostListFilters,
	normalizeDateRange,
	parsePostListFilters,
	toPostListApiParams,
} from "@/features/posts-filter/lib/postListFilters"

describe("postListFilters", () => {
	it("parsePostListFilters reads published date params", () => {
		const params = new URLSearchParams(
			"search=alpha&sort=likes&popular=true&published_from=2026-01-01&published_to=2026-02-01",
		)
		expect(parsePostListFilters(params, "published")).toEqual({
			search: "alpha",
			sort: "likes",
			sortOrder: "desc",
			popular: true,
			dateFrom: "2026-01-01",
			dateTo: "2026-02-01",
		})
	})

	it("parsePostListFilters reads updated date params for drafts", () => {
		const params = new URLSearchParams("updated_from=2026-03-01&updated_to=2026-03-31")
		expect(parsePostListFilters(params, "updated")).toEqual({
			search: "",
			sort: "newest",
			sortOrder: "desc",
			popular: false,
			dateFrom: "2026-03-01",
			dateTo: "2026-03-31",
		})
	})

	it("parsePostListFilters uses saved_at default for saved lists", () => {
		expect(parsePostListFilters(new URLSearchParams(), "published", {
			defaultSort: DEFAULT_SAVED_LIST_SORT,
		})).toEqual({
			search: "",
			sort: "saved_at",
			sortOrder: "desc",
			popular: false,
			dateFrom: "",
			dateTo: "",
		})
	})

	it("toPostListApiParams sends saved_at sort for saved default", () => {
		expect(
			toPostListApiParams(
				parsePostListFilters(new URLSearchParams(), "published", {
					defaultSort: DEFAULT_SAVED_LIST_SORT,
				}),
				"published",
				{ skip: 0, limit: 20 },
			),
		).toEqual({
			skip: 0,
			limit: 20,
			sort: "saved_at",
		})
	})

	it("toPostListApiParams sends order=asc for non-date sorts", () => {
		expect(
			toPostListApiParams(
				{
					search: "",
					sort: "likes",
					sortOrder: "asc",
					popular: false,
					dateFrom: "",
					dateTo: "",
				},
				"published",
				{ skip: 0, limit: 10 },
			),
		).toEqual({
			skip: 0,
			limit: 10,
			sort: "likes",
			order: "asc",
		})
	})

	it("normalizeDateRange swaps inverted dates", () => {
		expect(normalizeDateRange("2026-06-10", "2026-06-01")).toEqual({
			dateFrom: "2026-06-01",
			dateTo: "2026-06-10",
		})
	})

	it("normalizeDateRange keeps order when dates are valid", () => {
		expect(normalizeDateRange("2026-06-01", "2026-06-10")).toEqual({
			dateFrom: "2026-06-01",
			dateTo: "2026-06-10",
		})
	})

	it("toPostListApiParams sends swapped dates when range was inverted", () => {
		expect(
			toPostListApiParams(
				{
					search: "",
					sort: "newest",
					sortOrder: "desc",
					popular: false,
					dateFrom: "2026-06-10",
					dateTo: "2026-06-01",
				},
				"published",
				{ skip: 0, limit: 10 },
			),
		).toEqual({
			skip: 0,
			limit: 10,
			sort: "newest",
			published_from: "2026-06-01",
			published_to: "2026-06-10",
		})
	})

	it("applyNormalizedDateRangeToParams fixes URL params", () => {
		const params = new URLSearchParams("published_from=2026-06-10&published_to=2026-06-01")
		expect(applyNormalizedDateRangeToParams(params, "published")).toBe(true)
		expect(params.get("published_from")).toBe("2026-06-01")
		expect(params.get("published_to")).toBe("2026-06-10")
	})

	it("toPostListApiParams maps published filters to API query", () => {
		expect(
			toPostListApiParams(
				{
					search: "beta",
					sort: "comments",
					sortOrder: "desc",
					popular: true,
					dateFrom: "2026-04-01",
					dateTo: "2026-04-30",
				},
				"published",
				{ skip: 20, limit: 10 },
			),
		).toEqual({
			skip: 20,
			limit: 10,
			search: "beta",
			sort: "comments",
			popular: true,
			published_from: "2026-04-01",
			published_to: "2026-04-30",
		})
	})

	it("toPostListApiParams maps updated filters for drafts", () => {
		expect(
			toPostListApiParams(
				{
					search: "",
					sort: "oldest",
					sortOrder: "desc",
					popular: false,
					dateFrom: "2026-05-01",
					dateTo: "",
				},
				"updated",
				{ skip: 0, limit: 10 },
			),
		).toEqual({
			skip: 0,
			limit: 10,
			sort: "oldest",
			updated_from: "2026-05-01",
		})
	})

	it("buildPostListFilterKey changes when any filter changes", () => {
		const base = parsePostListFilters(new URLSearchParams(), "published")
		const withSearch = parsePostListFilters(new URLSearchParams("search=x"), "published")
		expect(buildPostListFilterKey(base, "published")).not.toBe(
			buildPostListFilterKey(withSearch, "published"),
		)
	})

	it("hasActivePostListFilters detects search, popular and dates", () => {
		expect(hasActivePostListFilters(parsePostListFilters(new URLSearchParams(), "published"))).toBe(false)
		expect(hasActivePostListFilters(
			parsePostListFilters(new URLSearchParams("popular=true"), "published"))).toBe(true)
		expect(hasActivePostListFilters(
			parsePostListFilters(new URLSearchParams("published_from=2026-01-01"), "published"))).toBe(true)
	})

	it("clearPostListFiltersFromParams removes filters but keeps sort", () => {
		const params = new URLSearchParams(
			"search=alpha&popular=true&published_from=2026-01-01&sort=likes&order=asc",
		)
		clearPostListFiltersFromParams(params)
		expect(params.toString()).toBe("sort=likes&order=asc")
	})
})
