import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, cleanup } from "@testing-library/react"
import { MemoryRouter } from "react-router"
import { Provider } from "react-redux"
import { configureStore } from "@reduxjs/toolkit"
import SocialCompleteEmailPage from "@/pages/social-complete-email/SocialCompleteEmailPage"
import { authReducer } from "@/features/auth/model/slice"

const renderWithStore = (path: string) => {
	const store = configureStore({ reducer: { auth: authReducer } })
	return render(
		<Provider store={store}>
			<MemoryRouter initialEntries={[path]}>
				<SocialCompleteEmailPage />
			</MemoryRouter>
		</Provider>
	)
}

describe("SocialCompleteEmailPage", () => {
	beforeEach(() => {
		vi.clearAllMocks()
	})

	afterEach(() => {
		cleanup()
	})

	it("renders native form with hidden token and correct action", () => {
		renderWithStore("/auth/social/complete-email?token=abc123")
		const form = screen.getByTestId("complete-email-form") as HTMLFormElement
		expect(form).toHaveAttribute("method", "POST")
		expect(form).toHaveAttribute("action", expect.stringContaining("/auth/oauth/vk/complete-email"))
		const hiddenInput = screen.getByDisplayValue("abc123")
		expect(hiddenInput).toHaveAttribute("type", "hidden")
		expect(hiddenInput).toHaveAttribute("name", "token")
	})

	it("redirects to home if token missing", () => {
		renderWithStore("/auth/social/complete-email")
		expect(screen.queryByTestId("complete-email-form")).toBeNull()
		expect(screen.getByText("Invalid Link")).toBeTruthy()
	})

	it("displays email input and continue button", () => {
		renderWithStore("/auth/social/complete-email?token=xyz")
		expect(screen.getByLabelText("Email")).toBeInTheDocument()
		const form = screen.getByTestId("complete-email-form")
		const button = form.querySelector('button[type="submit"]')
		expect(button).toBeInTheDocument()
		expect(button).toHaveTextContent("Continue")
	})

	it("does not have a custom onSubmit handler that prevents native submission", () => {
		renderWithStore("/auth/social/complete-email?token=abc")
		const form = screen.getByTestId("complete-email-form") as HTMLFormElement
		expect(form.onsubmit).toBeNull()
	})
})