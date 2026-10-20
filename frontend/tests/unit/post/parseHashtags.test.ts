import { describe, expect, it } from "vitest"
import { getHashtagSearchHref, parseHashtags } from "@/entities/post/model/parseHashtags"

describe("parseHashtags", () => {
	it("возвращает пустой массив для пустой строки", () => {
		expect(parseHashtags("")).toEqual([])
	})

	it("текст без тегов возвращает один текстовый сегмент", () => {
		expect(parseHashtags("just plain text")).toEqual([{ type: "text", value: "just plain text" }])
	})

	it("разбирает один хештег внутри текста", () => {
		expect(parseHashtags("hello #alpha world")).toEqual([
			{ type: "text", value: "hello " },
			{ type: "hashtag", value: "#alpha", tag: "alpha" },
			{ type: "text", value: " world" },
		])
	})

	it("разбирает несколько хештегов", () => {
		expect(parseHashtags("#nft and #design_tips")).toEqual([
			{ type: "hashtag", value: "#nft", tag: "nft" },
			{ type: "text", value: " and " },
			{ type: "hashtag", value: "#design_tips", tag: "design_tips" },
		])
	})
	
	it("распознаёт хештег в конце строки", () => {
		expect(parseHashtags("ends with #beta")).toEqual([
			{ type: "text", value: "ends with " },
			{ type: "hashtag", value: "#beta", tag: "beta" },
		])
	})

	it("распознаёт хештег в начале строки", () => {
		expect(parseHashtags("#start of line")).toEqual([
			{ type: "hashtag", value: "#start", tag: "start" },
			{ type: "text", value: " of line" },
		])
	})

	it("не линкует foo#bar (нет границы слова перед #)", () => {
		expect(parseHashtags("foo#bar")).toEqual([{ type: "text", value: "foo#bar" }])
	})

	it("не линкует email-подобный фрагмент user#123 без границы", () => {
		expect(parseHashtags("user#123")).toEqual([{ type: "text", value: "user#123" }])
	})

	it("поддерживает цифры и подчёркивания в теге", () => {
		expect(parseHashtags("#web3_dev")).toEqual([{ type: "hashtag", value: "#web3_dev", tag: "web3_dev" }])
	})

	it("не считает одиночный # хештегом", () => {
		expect(parseHashtags("just # symbol")).toEqual([{ type: "text", value: "just # symbol" }])
	})
	
	it("не считает '# Заголовок' хештегом (пробел после #)", () => {
		expect(parseHashtags("# Заголовок")).toEqual([{ type: "text", value: "# Заголовок" }])
	})

	it("останавливает тег на не-словарном символе", () => {
		expect(parseHashtags("#alpha-beta")).toEqual([
			{ type: "hashtag", value: "#alpha", tag: "alpha" },
			{ type: "text", value: "-beta" },
		])
	})

	it("линкует хештег после пунктуации", () => {
		expect(parseHashtags("(#tag)")).toEqual([
			{ type: "text", value: "(" },
			{ type: "hashtag", value: "#tag", tag: "tag" },
			{ type: "text", value: ")" },
		])
	})
})

describe("getHashtagSearchHref", () => {
	it("строит ссылку с закодированным #tag", () => {
		expect(getHashtagSearchHref("nft")).toBe("/?search=%23nft")
	})

	it("кодирует подчёркивание корректно", () => {
		expect(getHashtagSearchHref("design_tips")).toBe("/?search=%23design_tips")
	})
})