import { describe, expect, it } from "vitest"
import { stripMarkdownForPreview } from "@/entities/post/model/stripMarkdownForPreview"

describe("stripMarkdownForPreview", () => {
	it("убирает HR, bold и markdown-ссылки из сниппета ленты", () => {
		const raw = [
			"---",
			"__Post formatting sample__",
			"",
			"__[pica](https://nodeca.github.io/pica/demo/)__ - high quality image resize.",
		].join("\n")

		expect(stripMarkdownForPreview(raw)).toBe(
			"Post formatting sample\n\npica - high quality image resize.",
		)
	})

	it("сохраняет хештеги для PostTextWithHashtags", () => {
		expect(stripMarkdownForPreview("#ai #cursor #development")).toBe("#ai #cursor #development")
	})

	it("убирает markdown-заголовок с пробелом, но не #tag в тексте", () => {
		expect(stripMarkdownForPreview("## Horizontal Rules\n\n---")).toBe("Horizontal Rules")
	})

	it("убирает HTML из старого preview", () => {
		expect(stripMarkdownForPreview("The <u>agent</u> searches")).toBe("The agent searches")
	})

	it("возвращает plain text без изменений", () => {
		const plain = "Preview content for B with enough readable text."
		expect(stripMarkdownForPreview(plain)).toBe(plain)
	})
})
