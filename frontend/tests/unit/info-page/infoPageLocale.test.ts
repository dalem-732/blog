import { afterEach, describe, expect, it, vi } from "vitest"
import { pageContent, resolveInfoPageContent } from "@/pages/info-page/content"
import { resolveCookieConsentCopy } from "@/widgets/cookie-consent/content"

// resolveLocale читает navigator.language при каждом вызове, поэтому локаль
// достаточно подменить глобально - перезагружать модули не нужно.
const stubLanguage = (language: string) => {
	vi.stubGlobal("navigator", { language })
}

describe("resolveInfoPageContent", () => {
	afterEach(() => {
		vi.unstubAllGlobals()
	})

	it("отдаёт русскую Cookie-политику для ru-локали", () => {
		stubLanguage("ru-RU")
		const page = resolveInfoPageContent("cookie-policy")

		expect(page.title).toBe("Политика использования Cookie")
		expect(page.content[0]).toContain("PostLink использует файлы Cookie")
	})

	it("для остальных локалей отдаёт английскую версию", () => {
		stubLanguage("de-DE")
		const page = resolveInfoPageContent("cookie-policy")

		expect(page.title).toBe("Cookie Policy")
		expect(page.content[0]).toContain("PostLink uses cookies")
	})

	it("не трогает одноязычные страницы", () => {
		stubLanguage("ru-RU")

		expect(resolveInfoPageContent("terms")).toEqual(pageContent.terms)
	})

	it("страница и попап используют одну локаль", () => {
		stubLanguage("ru-RU")

		expect(resolveInfoPageContent("cookie-policy").title).toBe("Политика использования Cookie")
		expect(resolveCookieConsentCopy().accept).toBe("Принять")

		stubLanguage("en-US")

		expect(resolveInfoPageContent("cookie-policy").title).toBe("Cookie Policy")
		expect(resolveCookieConsentCopy().accept).toBe("Accept")
	})
})
