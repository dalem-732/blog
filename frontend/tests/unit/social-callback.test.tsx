// @vitest-environment jsdom
import { vi } from "vitest"
import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { render, screen, waitFor, cleanup, act } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router"
import { Provider } from "react-redux"
import { configureStore } from "@reduxjs/toolkit"
import SocialCallbackPage from "@/pages/social-callback-page/SocialCallbackPage"
import { authReducer } from "@/features/auth/model/slice"
import { userReducer } from "@/entities/user/model/slice"
import type { AxiosResponse, InternalAxiosRequestConfig } from "axios"
import { privateApi } from "@/shared/api/config"

describe("SocialCallbackPage", () => {
	afterEach(cleanup)

	const renderWithRouter = (searchParams: string) => {
		const store = configureStore({
			reducer: { auth: authReducer, user: userReducer },
			middleware: (getDefaultMiddleware) => getDefaultMiddleware(),
		})
		return render(
			<Provider store={store}>
				<MemoryRouter initialEntries={[`/auth/social/callback${searchParams}`]}>
					<Routes>
						<Route path="/auth/social/callback" element={<SocialCallbackPage />} />
						<Route path="/" element={<div>Home Page</div>} />
					</Routes>
				</MemoryRouter>
			</Provider>,
		)
	}

	beforeEach(() => {
		vi.clearAllMocks()
	})

	it("shows loading state while processing", () => {
		renderWithRouter("?status=success")
		expect(screen.getByText("Completing sign-in...")).toBeTruthy()
	})

	it("calls completeSocialLogin on success and confirms the session via GET /users/me", async () => {
		const mockUser = { id: "1", email: "test@example.com", has_password: true }

		// Cookie-only: бэк уже поставил HttpOnly cookie на шаге OAuth-редиректа
		// (backend#54). completeSocialLogin НЕ делает POST и не читает
		// access_token из тела — только подтверждает сессию через GET /users/me.
		const getSpy = vi.spyOn(privateApi, "get").mockResolvedValueOnce({
			data: mockUser,
			status: 200,
			statusText: "OK",
			headers: {},
			config: {} as InternalAxiosRequestConfig,
		} as AxiosResponse)

		await act(async () => {
			renderWithRouter("?status=success")
		})

		await waitFor(() => {
			expect(getSpy).toHaveBeenCalledWith("/users/me")
		})
	})

	it("shows error message on status=error", async () => {
		await act(async () => {
			renderWithRouter("?status=error")
		})
		await waitFor(() => {
			expect(screen.getByText("We couldn't complete sign-in. Try another method.")).toBeTruthy()
		})
		expect(screen.getByRole("button", { name: "Go to Home" })).toBeTruthy()
	})

	it("handles status=success without code as valid", async () => {
		const getSpy = vi.spyOn(privateApi, "get").mockResolvedValueOnce({
			data: { id: "1", email: "test@example.com", has_password: false },
			status: 200,
			statusText: "OK",
			headers: {},
			config: {} as InternalAxiosRequestConfig,
		} as AxiosResponse)

		await act(async () => {
			renderWithRouter("?status=success")
		})

		await waitFor(() => {
			expect(getSpy).toHaveBeenCalledWith("/users/me")
		})

		await waitFor(() => {
			expect(screen.queryByText("Invalid callback parameters.")).toBeNull()
			expect(screen.queryByText("Authentication Failed")).toBeNull()
		}, { timeout: 3000 })
	})

	it("shows error on completeSocialLogin rejection", async () => {
		// Cookie не выставилась / сессия не подтвердилась — GET /users/me падает,
		// completeSocialLogin должен показать ошибку.
		vi.spyOn(privateApi, "get").mockRejectedValue(new Error("Network error"))

		await act(async () => {
			renderWithRouter("?status=success")
		})

		await waitFor(() => {
			expect(screen.getByText("Authentication Failed")).toBeTruthy()
			expect(screen.getByText("Something went wrong during social login.")).toBeTruthy()
		})
	})
})
