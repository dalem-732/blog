// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { configureStore } from "@reduxjs/toolkit"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router"
import type { ReactElement } from "react"
import { PostPublicationPreviewModal } from "@/features/post-preview/ui/PostPublicationPreviewModal"
import { userReducer } from "@/entities/user/model/slice"
import type { IUser } from "@/entities/user/model/types"

afterEach(cleanup)

const mockUser: IUser = {
	id: "00000000-0000-0000-0000-000000000001",
	email: "user@example.com",
	username: "preview_user",
	avatar_url: "https://example.com/avatar.png",
	role: "user",
	is_verified: true,
	created_at: "2026-01-01T00:00:00.000Z",
}

const defaultProps = {
	close: vi.fn(),
	title: "Preview title",
	content: "**bold** text with #nft hashtag",
	image_urls: [] as string[],
}

const renderModal = (
	props: Partial<typeof defaultProps> = {},
	user: IUser | null = mockUser,
) => {
	const store = configureStore({
		reducer: { user: userReducer },
		preloadedState: {
			user: { user, isLoading: false, isError: "" },
		},
	})

	const mergedProps = { ...defaultProps, ...props, close: props.close ?? vi.fn() }

	const ui = (
		<Provider store={store}>
			<MemoryRouter>
				<PostPublicationPreviewModal {...mergedProps} />
			</MemoryRouter>
		</Provider>
	) as ReactElement

	return { ...render(ui), close: mergedProps.close }
}

describe("PostPublicationPreviewModal", () => {
	it("renders title, markdown body, and author username", () => {
		renderModal()

		expect(screen.getByRole("heading", { name: "Preview title" })).toBeTruthy()
		expect(document.querySelector("strong")?.textContent).toBe("bold")
		expect(screen.getByText("preview_user")).toBeTruthy()
	})

	it("renders hashtag links pointing to search", () => {
		renderModal()

		expect(screen.getByRole("link", { name: "#nft" }).getAttribute("href")).toBe("/?search=%23nft")
	})

	it("uses default avatar when current user has no avatar_url", () => {
		renderModal({}, { ...mockUser, avatar_url: "" })

		const avatar = screen.getByAltText("Avatar")
		expect(avatar.getAttribute("src")).toMatch(/profile/)
	})

	it("renders images from image_urls", () => {
		renderModal({ image_urls: ["data:image/png;base64,abc", "data:image/png;base64,def"] })

		expect(screen.getByAltText("Preview title 1")).toBeTruthy()
		expect(screen.getByAltText("Preview title 2")).toBeTruthy()
	})

	it("calls close when X button is clicked", () => {
		const { close } = renderModal()

		fireEvent.click(screen.getByTestId("post-preview-close"))
		expect(close).toHaveBeenCalledTimes(1)
	})

	it("calls close when backdrop is clicked", () => {
		const { close } = renderModal()

		fireEvent.click(screen.getByTestId("post-preview-modal-backdrop"))
		expect(close).toHaveBeenCalledTimes(1)
	})

	it("calls close on Escape key", () => {
		const { close } = renderModal()

		globalThis.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
		expect(close).toHaveBeenCalledTimes(1)
	})

	it("opens hashtag search in a new tab without closing preview or in-app navigation", () => {
		const openSpy = vi.spyOn(globalThis, "open").mockReturnValue(null)
		const { close } = renderModal({ content: "Check #design in preview" })

		fireEvent.click(screen.getByRole("link", { name: "#design" }))

		expect(close).not.toHaveBeenCalled()
		expect(openSpy).toHaveBeenCalledWith("/?search=%23design", "_blank", "noopener,noreferrer")

		openSpy.mockRestore()
	})
})
