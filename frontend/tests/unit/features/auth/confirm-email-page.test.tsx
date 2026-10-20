// @vitest-environment jsdom
import { StrictMode, type ReactElement } from "react"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import { configureStore } from "@reduxjs/toolkit"
import { Provider } from "react-redux"
import { createMemoryRouter, RouterProvider } from "react-router"
import axios from "axios"

const storage = new Map<string, string>()
vi.stubGlobal("localStorage", {
	getItem: (key: string) => storage.get(key) ?? null,
	setItem: (key: string, value: string) => {
		storage.set(key, value)
	},
	removeItem: (key: string) => {
		storage.delete(key)
	},
	clear: () => {
		storage.clear()
	},
	get length() {
		return storage.size
	},
	key: (index: number) => Array.from(storage.keys())[index] ?? null,
})

vi.mock("axios", async () => {
	const actual = await vi.importActual<typeof import("axios")>("axios")
	return {
		...actual,
		default: {
			...actual.default,
			get: vi.fn(),
			isAxiosError: actual.default.isAxiosError,
		},
	}
})

describe("ConfirmEmailPage", () => {
	let ConfirmEmailPage: typeof import("@/pages/confirm-email-page/ConfirmEmailPage").default
	let authReducer: typeof import("@/features/auth/model/slice").authReducer

	const mockGet = vi.mocked(axios.get)

	beforeAll(async () => {
		const pageModule = await import("@/pages/confirm-email-page/ConfirmEmailPage")
		const slice = await import("@/features/auth/model/slice")
		ConfirmEmailPage = pageModule.default
		authReducer = slice.authReducer
	})

	beforeEach(() => {
		storage.clear()
		mockGet.mockReset()
		vi.useRealTimers()
	})

	afterEach(() => {
		cleanup()
		vi.useRealTimers()
	})

	const renderPage = (initialEntry: string) => {
		const store = configureStore({
			reducer: { auth: authReducer },
		})

		const router = createMemoryRouter(
			[
				{ path: "/", element: <div>Home</div> },
				{ path: "/confirm-email", element: <ConfirmEmailPage /> },
			],
			{ initialEntries: [initialEntry] },
		)

		const ui = (
			<Provider store={store}>
				<RouterProvider router={router} />
			</Provider>
		) as ReactElement

		return { store, router, ...render(ui) }
	}

	it("без token не вызывает API и показывает ошибку", async () => {
		renderPage("/confirm-email")

		expect(screen.getByText("Invalid or missing confirmation link.")).not.toBeNull()
		expect(mockGet).not.toHaveBeenCalled()
	})

	it("с token сразу показывает loading до ответа API", () => {
		mockGet.mockImplementation(() => new Promise(() => {}))
		renderPage("/confirm-email?token=pending-token")

		expect(screen.getByText("Confirming your email...")).not.toBeNull()
		expect(mockGet).toHaveBeenCalledTimes(1)
	})

	it("при успехе показывает success-текст", async () => {
		mockGet.mockResolvedValue({ data: { message: "ok" } })
		renderPage("/confirm-email?token=valid-token")

		await waitFor(() => {
			expect(screen.getByRole("heading", { name: "Email Confirmed" })).not.toBeNull()
		})
		expect(screen.getByText("Your email has been confirmed. You can sign in now.")).not.toBeNull()
	})

	it("при ошибке API показывает EN-сообщение со страницы", async () => {
		mockGet.mockRejectedValue({
			isAxiosError: true,
			response: {
				data: { detail: "Неверный или истекший токен" },
				status: 400,
			},
		})
		renderPage("/confirm-email?token=bad-token")

		await waitFor(() => {
			expect(screen.getByText("This confirmation link is invalid or has expired.")).not.toBeNull()
		})
	})

	it("в StrictMode отправляет verify только один раз", async () => {
		mockGet.mockResolvedValue({ data: { message: "ok" } })

		const store = configureStore({ reducer: { auth: authReducer } })
		const router = createMemoryRouter(
			[
				{ path: "/", element: <div>Home</div> },
				{ path: "/confirm-email", element: <ConfirmEmailPage /> },
			],
			{ initialEntries: ["/confirm-email?token=strict-token"] },
		)

		render(
			<StrictMode>
				<Provider store={store}>
					<RouterProvider router={router} />
				</Provider>
			</StrictMode>,
		)

		await waitFor(() => {
			expect(screen.getByRole("heading", { name: "Email Confirmed" })).not.toBeNull()
		})
		expect(mockGet).toHaveBeenCalledTimes(1)
	})

	it("после успеха через 2 с редиректит на / и открывает модалку", async () => {
		vi.useFakeTimers()
		mockGet.mockResolvedValue({ data: { message: "ok" } })

		const { store, router } = renderPage("/confirm-email?token=redirect-token")

		await act(async () => {
			await Promise.resolve()
			await Promise.resolve()
		})

		expect(screen.getByRole("heading", { name: "Email Confirmed" })).not.toBeNull()

		act(() => {
			vi.advanceTimersByTime(2000)
		})

		expect(router.state.location.pathname).toBe("/")
		expect(store.getState().auth.isLoginModalOpen).toBe(true)
	})
})
