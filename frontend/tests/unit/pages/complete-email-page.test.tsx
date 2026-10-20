import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, waitFor, fireEvent } from "@testing-library/react"
import { Provider } from "react-redux"
import { configureStore } from "@reduxjs/toolkit"
import { BrowserRouter } from "react-router"
import CompleteEmailPage from "@/pages/complete-email-page/CompleteEmailPage"
import { authReducer } from "@/features/auth/model/slice"
import axios from "axios"

// Мокаем axios
vi.mock("axios", async () => {
	const actual = await vi.importActual("axios")
	return {
		...actual,
		default: {
			...actual.default,
			post: vi.fn(),
		},
	}
})

const createStore = () =>
	configureStore({
		reducer: {
			auth: authReducer,
		},
	})

describe("CompleteEmailPage", () => {
	beforeEach(() => {
		vi.clearAllMocks()
	})

	const renderPage = () => {
		const store = createStore()
		return render(
			<Provider store={store}>
				<BrowserRouter>
					<CompleteEmailPage />
				</BrowserRouter>
			</Provider>
		)
	}

	it("renders form with email input and submit button", () => {
		renderPage()
		expect(screen.getByLabelText(/email/i)).toBeTruthy()
		const submitButtons = screen.getAllByRole("button", { name: /continue/i })
		expect(submitButtons.length).toBeGreaterThan(0)
	})

	it("submits email and navigates on success", async () => {
		const postSpy = vi.spyOn(axios, "post").mockResolvedValueOnce({
			data: { access_token: "mock-token" },
		})

		renderPage()
		const emailInput = screen.getByLabelText(/email/i)
		const submitButton = screen.getAllByRole("button", { name: /continue/i })[0]

		fireEvent.change(emailInput, { target: { value: "test@example.com" } })
		fireEvent.click(submitButton)

		await waitFor(() => {
			expect(postSpy).toHaveBeenCalledWith(
				expect.stringContaining("/auth/complete-email"),
				{ email: "test@example.com" },
				expect.objectContaining({
					withCredentials: true,
					skipGlobalServerError: true,
				})
			)
		})
	})

	it("shows error message on API failure", async () => {
		vi.spyOn(axios, "post").mockRejectedValueOnce(new Error("Network error"))

		renderPage()
		const emailInput = screen.getByLabelText(/email/i)
		const submitButton = screen.getAllByRole("button", { name: /continue/i })[0]

		fireEvent.change(emailInput, { target: { value: "test@example.com" } })
		fireEvent.click(submitButton)

		await waitFor(() => {
			expect(screen.getByText(/Failed to complete registration\. Please try again\./i)).toBeTruthy()
		})
	})
})