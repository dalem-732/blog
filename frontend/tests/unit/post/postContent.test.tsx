// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { createMemoryRouter, MemoryRouter, RouterProvider } from "react-router"
import type { ReactElement } from "react"
import { PostTextWithHashtags } from "@/entities/post/ui/PostTextWithHashtags"
import { PostRichContent } from "@/entities/post/ui/PostRichContent"
import { PostMarkdownBody } from "@/entities/post/ui/PostMarkdownBody"

afterEach(cleanup)

const renderWithRouter = (ui: ReactElement) =>
	render(<MemoryRouter>{ui}</MemoryRouter>)

describe("PostTextWithHashtags", () => {
	it("рендерит обычный текст и кликабельный хештег", () => {
		renderWithRouter(<PostTextWithHashtags text="Hello #alpha" />)

		const link = screen.getByRole("link", { name: "#alpha" })
		expect(link.getAttribute("href")).toBe("/?search=%23alpha")
		expect(screen.getByText(/Hello/)).toBeTruthy()
	})

	it("рендерит несколько хештегов со ссылками на /?search=%23…", () => {
		renderWithRouter(<PostTextWithHashtags text="#nft and #design_tips" />)

		expect(screen.getByRole("link", { name: "#nft" }).getAttribute("href")).toBe("/?search=%23nft")
		expect(screen.getByRole("link", { name: "#design_tips" }).getAttribute("href")).toBe(
			"/?search=%23design_tips",
		)
	})

	it("с linkHashtags={false} рендерит #tag без ссылки", () => {
		renderWithRouter(<PostTextWithHashtags text="Hello #alpha" linkHashtags={false} />)

		expect(screen.queryByRole("link", { name: "#alpha" })).toBeNull()
		expect(screen.getByText("#alpha").className).toContain("text-brand")
	})
})

describe("PostRichContent", () => {
	it("рендерит жирный текст и кликабельный #tag в одном абзаце", () => {
		renderWithRouter(<PostRichContent content={"**bold** and #beta"} />)

		expect(document.querySelector("strong")?.textContent).toBe("bold")
		expect(screen.getByRole("link", { name: "#beta" }).getAttribute("href")).toBe("/?search=%23beta")
	})

	it("рендерит списки из Markdown", () => {
		renderWithRouter(<PostRichContent content={"- one\n- two"} />)

		expect(document.querySelectorAll("li").length).toBe(2)
	})

	it("не превращает Markdown-заголовок '# Заголовок' в ссылку-хештег", () => {
		renderWithRouter(<PostRichContent content={"# Заголовок"} />)

		expect(screen.queryByRole("link")).toBeNull()
		expect(document.querySelector("h1")?.textContent).toBe("Заголовок")
	})

	it("клик по хештегу ведёт на поиск в том же окне", () => {
		const router = createMemoryRouter(
			[
				{ path: "/posts/:id", element: <PostRichContent content="See #nft in body" /> },
				{ path: "/", element: <div>Feed</div> },
			],
			{ initialEntries: ["/posts/post-1"] },
		)

		render(<RouterProvider router={router} />)

		const hashtagLink = screen.getByRole("link", { name: "#nft" })
		expect(hashtagLink.getAttribute("target")).toBeNull()
		fireEvent.click(hashtagLink)

		expect(router.state.location.pathname).toBe("/")
		expect(router.state.location.search).toBe("?search=%23nft")
	})
})

describe("PostMarkdownBody", () => {
	it("рендерит жирный Markdown без hashtag-ссылок", () => {
		render(<PostMarkdownBody content={"**bold** text"} />)

		expect(document.querySelector("strong")?.textContent).toBe("bold")
		expect(screen.queryByRole("link")).toBeNull()
	})

	it("не превращает #tag в тексте в ссылку", () => {
		render(<PostMarkdownBody content={"See #alpha in plain markdown"} />)

		expect(screen.queryByRole("link")).toBeNull()
		expect(screen.getByText(/See #alpha in plain markdown/)).toBeTruthy()
	})
})