import { describe, expect, it } from "vitest"
import { pageContent } from "@/pages/info-page/content"

const INFO_PAGE_KEYS = [
	"about",
	"careers",
	"press",
	"blog",
	"terms",
	"privacy",
	"personal-data-policy",
	"cookie-policy",
	"guidelines",
	"contact",
] as const

describe("pageContent", () => {
	it.each(INFO_PAGE_KEYS)("%s has non-empty title and content", (key) => {
		const page = pageContent[key]

		expect(page.title.trim().length).toBeGreaterThan(0)

		if (Array.isArray(page.content)) {
			expect(page.content.length).toBeGreaterThan(0)
			for (const paragraph of page.content) {
				expect(paragraph.trim().length).toBeGreaterThan(0)
			}
			return
		}

		expect(String(page.content).trim().length).toBeGreaterThan(0)
	})
})