import { describe, expect, it } from "vitest"
import { sanitizePostContent, stripHtmlTags } from "@/entities/post/model/sanitizePostContent"

describe("stripHtmlTags", () => {
	it("removes underline tags and keeps inner text", () => {
		expect(stripHtmlTags("The <u>agent</u> searches")).toBe("The agent searches")
	})

	it("removes alignment div wrappers", () => {
		expect(stripHtmlTags('<div style="text-align:center">Centered text</div>')).toBe("\nCentered text\n")
	})

	it("leaves markdown unchanged when there are no HTML tags", () => {
		const markdown = "**bold** and #tag in markdown"
		expect(stripHtmlTags(markdown)).toBe(markdown)
	})
})

describe("sanitizePostContent", () => {
	it("reports hadHtml when tags were stripped", () => {
		const result = sanitizePostContent("Hello <u>world</u>")
		expect(result.hadHtml).toBe(true)
		expect(result.content).toBe("Hello world")
	})

	it("returns original content when no HTML is present", () => {
		const markdown = "- list item with **bold** text"
		const result = sanitizePostContent(markdown)
		expect(result.hadHtml).toBe(false)
		expect(result.content).toBe(markdown)
	})
})
