// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"
import { createMemoryRouter, MemoryRouter, RouterProvider } from "react-router"
import { PostFilters } from "@/features/posts-filter/ui/PostFilters"

afterEach(cleanup)

describe("PostFilters", () => {
	it("подхватывает #tag из URL при переходе по ссылке хештега", () => {
		render(
			<MemoryRouter initialEntries={["/?search=%23alpha"]}>
				<PostFilters />
			</MemoryRouter>,
		)

		const input = screen.getByPlaceholderText("Search") as HTMLInputElement
		expect(input.value).toBe("#alpha")
	})

	it("пустой search в URL оставляет поле пустым", () => {
		render(
			<MemoryRouter initialEntries={["/"]}>
				<PostFilters />
			</MemoryRouter>,
		)

		const input = screen.getByPlaceholderText("Search") as HTMLInputElement
		expect(input.value).toBe("")
	})

	it("не дублирует history, если search в URL уже совпадает с полем", async () => {
		vi.useFakeTimers()

		const router = createMemoryRouter(
			[
				{ path: "/", element: <PostFilters /> },
				{ path: "/posts/:id", element: <div>Post page</div> },
			],
			{ initialEntries: ["/posts/post-1", "/?search=%23post"], initialIndex: 1 },
		)

		render(<RouterProvider router={router} />)

		await vi.advanceTimersByTimeAsync(500)

		router.navigate(-1)
		expect(router.state.location.pathname).toBe("/posts/post-1")

		vi.useRealTimers()
	})

	it("не вкладывает pill-класс DatePicker и показывает крестик сброса выбранной даты", () => {
		render(
			<MemoryRouter initialEntries={["/?published_from=2026-09-02"]}>
				<PostFilters />
			</MemoryRouter>,
		)

		const fields = document.querySelectorAll(".post-filter-date-field")
		expect(fields).toHaveLength(2)
		for (const field of fields) {
			expect(field.querySelector(".post-filter-date-field")).toBeNull()
			expect(field.querySelector(".post-filter-date-picker")).not.toBeNull()
		}

		expect(screen.getByDisplayValue("09/02/2026")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument()
	})
})
