// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest"
import { render, screen, waitFor, cleanup, act } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router"
import { Provider } from "react-redux"
import { configureStore } from "@reduxjs/toolkit"
import SocialCompleteEmailPage from "@/pages/social-complete-email/SocialCompleteEmailPage"
import SocialCallbackPage from "@/pages/social-callback-page/SocialCallbackPage"
import { authReducer } from "@/features/auth/model/slice"
import { privateApi } from "@/shared/api/config"
import type { AxiosResponse, InternalAxiosRequestConfig } from "axios"

describe("VK OAuth flow", () => {
	afterEach(() => {
		cleanup()
		vi.clearAllMocks()
	})

	const renderCompleteEmail = (token: string) => {
		const store = configureStore({
			reducer: { auth: authReducer },
		})
		return render(
			<Provider store={store}>
				<MemoryRouter initialEntries={[`/auth/social/complete-email?token=${token}`]}>
					<Routes>
						<Route path="/auth/social/complete-email" element={<SocialCompleteEmailPage />} />
						<Route path="/" element={<div>Home</div>} />
					</Routes>
				</MemoryRouter>
			</Provider>
		)
	}

	const renderCallback = (search: string, store = configureStore({ reducer: { auth: authReducer } })) => {
		return render(
			<Provider store={store}>
				<MemoryRouter initialEntries={[`/auth/social/callback${search}`]}>
					<Routes>
						<Route path="/auth/social/callback" element={<SocialCallbackPage />} />
						<Route path="/" element={<div>Home</div>} />
					</Routes>
				</MemoryRouter>
			</Provider>
		)
	}

	it("VK with email: redirects to home and confirms session via GET /users/me", async () => {
		// В cookie-only модели бэк уже поставил HttpOnly cookie на шаге
		// oauth callback — completeSocialLogin() не ходит за токеном через
		// /auth/refresh, а просто подтверждает сессию через GET /users/me.
		const getSpy = vi.spyOn(privateApi, "get").mockResolvedValue({
			data: { id: "1", email: "vk@example.com", has_password: false },
			status: 200,
			statusText: "OK",
			headers: {},
			config: {} as InternalAxiosRequestConfig,
		} as AxiosResponse)

		const store = configureStore({ reducer: { auth: authReducer } })
		await act(async () => {
			renderCallback("?status=success", store)
		})

		await waitFor(() => {
			expect(getSpy).toHaveBeenCalledWith("/users/me")
			expect(store.getState().auth.isAuth).toBe(true)
			expect(store.getState().auth.isBootstrapping).toBe(false)
		})
	})

	it("VK without email: shows complete-email form with hidden token and POST action", async () => {
		const token = "pending-token-123"
		renderCompleteEmail(token)

		const form = screen.getByTestId("complete-email-form") as HTMLFormElement
		expect(form).toBeInTheDocument()
		expect(form.method.toUpperCase()).toBe("POST")
		expect(form.action).toContain("/auth/oauth/vk/complete-email")

		const hiddenInput = screen.getByDisplayValue(token)
		expect(hiddenInput).toHaveAttribute("type", "hidden")
		expect(hiddenInput).toHaveAttribute("name", "token")

		const emailInput = screen.getByLabelText("Email") as HTMLInputElement
		expect(emailInput).toBeInTheDocument()
		expect(emailInput).toHaveAttribute("type", "email")
		const continueButton = screen.getByRole("button", { name: "Continue" })
		expect(continueButton).toBeInTheDocument()
		expect(continueButton).toHaveAttribute("type", "submit")
	})

	it("VK without email: form has native POST action and no custom onSubmit handler", async () => {
		const token = "pending-token-456"
		renderCompleteEmail(token)
		const form = screen.getByTestId("complete-email-form") as HTMLFormElement
		expect(form.onsubmit).toBeNull()
	})

	it("shows English error message on OAuth callback error", async () => {
		await act(async () => {
			renderCallback("?status=error")
		})
		await waitFor(() => {
			expect(screen.getByText("Authentication Failed")).toBeTruthy()
			expect(screen.getByText("We couldn't complete sign-in. Try another method.")).toBeTruthy()
		})
		expect(screen.getByRole("button", { name: "Go to Home" })).toBeInTheDocument()
	})

	it("shows generic error for unknown callback status", async () => {
		await act(async () => {
			renderCallback("?status=unknown")
		})
		await waitFor(() => {
			expect(screen.getByText("Invalid callback parameters.")).toBeInTheDocument()
		})
	})
})