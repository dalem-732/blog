// tests/unit/LoginModal.test.tsx
// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest"
import { cleanup, render, screen, fireEvent, waitFor, act } from "@testing-library/react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router"
import { configureStore } from "@reduxjs/toolkit"
import LoginModal from "@/features/auth/ui/login-modal/LoginModal"
import { authReducer } from "@/features/auth/model/slice"
import { userReducer } from "@/entities/user/model/slice"

afterEach(cleanup)

// Мок localStorage
const storage = new Map<string, string>()
vi.stubGlobal("localStorage", {
	getItem: (key: string) => storage.get(key) ?? null,
	setItem: (key: string, value: string) => { storage.set(key, value) },
	removeItem: (key: string) => { storage.delete(key) },
	clear: () => { storage.clear() },
	get length() { return storage.size },
	key: (index: number) => Array.from(storage.keys())[index] ?? null,
})

describe("LoginModal", () => {
	const createStore = (isOpen = true) =>
		configureStore({
			reducer: { auth: authReducer, user: userReducer },
			preloadedState: {
				auth: {
					isLoginModalOpen: isOpen,
					isForgotPasswordModalOpen: false,
					isAuth: false,
					isBootstrapping: true,
					isLoading: false,
					error: null,
					success: null,
					protectedRoutePendingKey: null,
					protectedAuthDismissedFor: null,
					pendingRedirectPath: null,
					pendingResendEmail: null,
				},
				user: { user: null, isLoading: false, isError: null },
			},
		})

	const renderModal = (isOpen = true) => {
		const store = createStore(isOpen)
		render(
			<Provider store={store}>
				<MemoryRouter>
					<LoginModal />
				</MemoryRouter>
			</Provider>,
		)
		return store
	}

	const acceptAgreements = () => {
		fireEvent.click(screen.getByRole("checkbox", { name: /Privacy Policy/i }))
		fireEvent.click(screen.getByRole("checkbox", { name: /Terms of Service/i }))
	}

	const withMockLocation = async (run: () => Promise<void>) => {
		const originalLocation = window.location
		Object.defineProperty(window, "location", {
			configurable: true,
			value: { href: "" },
		})
		try {
			await run()
		} finally {
			Object.defineProperty(window, "location", {
				configurable: true,
				value: originalLocation,
			})
		}
	}

	// ----- Тесты для Sign In -----
	it("Sign In: email-форма сверху, social и галочки снизу; social disabled без согласий", async () => {
		renderModal()
		const email = screen.getByLabelText("Email")
		const yandex = screen.getByText("Yandex").closest("button")!
		const privacy = screen.getByRole("checkbox", { name: /Privacy Policy/i })

		expect(email.compareDocumentPosition(yandex) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
		expect(yandex.compareDocumentPosition(privacy) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
		expect(yandex).toBeDisabled()
		expect(screen.getByText("VK").closest("button")).toBeDisabled()

		fireEvent.change(email, { target: { value: "user@example.com" } })
		fireEvent.change(screen.getByLabelText("Password"), {
			target: { value: "Abcdefghijk1!" },
		})
		fireEvent.blur(screen.getByLabelText("Password"))

		await waitFor(() => {
			expect(screen.getByTestId("sign-in-btn")).toBeEnabled()
		})
		expect(yandex).toBeDisabled()
	})

	it("Sign In: без согласий social клик не редиректит", async () => {
		await withMockLocation(async () => {
			renderModal()
			await act(async () => {
				fireEvent.click(screen.getByText("Yandex"))
			})
			expect(window.location.href).toBe("")
		})
	})

	it("Sign In: после согласий Yandex редиректит на oauth start", async () => {
		await withMockLocation(async () => {
			renderModal()
			await act(async () => {
				acceptAgreements()
			})
			expect(screen.getByText("Yandex").closest("button")).toBeEnabled()
			await act(async () => {
				fireEvent.click(screen.getByText("Yandex"))
			})
			await waitFor(() => {
				expect(window.location.href).toContain("/auth/oauth/yandex/start")
			})
		})
	})

	it("Sign In: после согласий VK редиректит на oauth start", async () => {
		await withMockLocation(async () => {
			renderModal()
			await act(async () => {
				acceptAgreements()
			})
			await act(async () => {
				fireEvent.click(screen.getByText("VK"))
			})
			await waitFor(() => {
				expect(window.location.href).toContain("/auth/oauth/vk/start")
			})
		})
	})

	// ----- Тесты для Sign Up -----
	it("Sign Up: Create Account и social disabled; галочки внизу", () => {
		renderModal()
		fireEvent.click(screen.getByTestId("auth-tab-signup"))

		const createBtn = screen.getByTestId("create-account-btn")
		const yandex = screen.getByText("Yandex").closest("button")!
		const privacy = screen.getByRole("checkbox", { name: /Privacy Policy/i })

		expect(createBtn).toBeDisabled()
		expect(yandex).toBeDisabled()
		expect(screen.getByText("VK").closest("button")).toBeDisabled()
		expect(createBtn.compareDocumentPosition(yandex) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
		expect(yandex.compareDocumentPosition(privacy) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
	})

	it("Sign Up: сохраняет email из Sign In только в поле Email", () => {
		renderModal()
		const loginEmail = screen.getByLabelText("Email")
		fireEvent.change(loginEmail, { target: { value: "failed@example.com" } })

		fireEvent.click(screen.getByTestId("auth-tab-signup"))

		const signupEmail = screen.getByLabelText("Email")
		const nickname = screen.getByLabelText("Nickname")
		expect(signupEmail).toHaveValue("failed@example.com")
		expect(nickname).toHaveValue("")
		expect(signupEmail).toHaveAttribute("name", "email")
		expect(signupEmail).toHaveAttribute("autocomplete", "username")
		expect(nickname).toHaveAttribute("name", "username")
		expect(nickname).toHaveAttribute("autocomplete", "nickname")
	})

	it("Sign Up: после согласий social редиректит", async () => {
		await withMockLocation(async () => {
			renderModal()
			fireEvent.click(screen.getByTestId("auth-tab-signup"))
			await act(async () => {
				acceptAgreements()
			})
			expect(screen.getByText("Yandex").closest("button")).toBeEnabled()
			await act(async () => {
				fireEvent.click(screen.getByText("Yandex"))
			})
			await waitFor(() => {
				expect(window.location.href).toContain("/auth/oauth/yandex/start")
			})
		})
	})

	// ----- Тест overlay (scroll) -----
	it("overlay скроллится при нехватке высоты (overflow-y-auto на overlay)", () => {
		renderModal()
		const overlay = screen.getByTestId("auth-modal-overlay")
		const modal = screen.getByTestId("auth-modal")
		expect(overlay.className).toContain("overflow-y-auto")
		expect(overlay.className).toContain("fixed")
		expect(modal.className).not.toContain("overflow-y-auto")
		expect(modal.className).not.toContain("max-h-")
		const shell = overlay.querySelector(".pointer-events-none")
		expect(shell?.className).toContain("items-center")
		expect(modal.className).toContain("pointer-events-auto")
	})

	// ----- Тесты закрытия -----
	it("закрывает модалку по клику на крестик", () => {
		const closeSpy = vi.fn()
		const store = createStore(true)
		render(
			<Provider store={store}>
				<MemoryRouter>
					<LoginModal close={closeSpy} />
				</MemoryRouter>
			</Provider>,
		)
		fireEvent.click(screen.getByTestId("auth-modal-close"))
		expect(closeSpy).toHaveBeenCalled()
	})

	it("закрывает модалку по клику на backdrop", () => {
		const closeSpy = vi.fn()
		const store = createStore(true)
		render(
			<Provider store={store}>
				<MemoryRouter>
					<LoginModal close={closeSpy} />
				</MemoryRouter>
			</Provider>,
		)
		fireEvent.click(screen.getByTestId("auth-modal-backdrop"))
		expect(closeSpy).toHaveBeenCalled()
	})

	// ----- Дополнительные сценарии -----
	it("Sign In: после oauth-клика pageshow снова включает social при галочках", async () => {
		await withMockLocation(async () => {
			renderModal()
			await act(async () => {
				acceptAgreements()
			})
			await act(async () => {
				fireEvent.click(screen.getByText("Yandex"))
			})
			expect(screen.getByText("Yandex").closest("button")).toBeDisabled()

			await act(async () => {
				window.dispatchEvent(new Event("pageshow"))
			})
			await waitFor(() => {
				expect(screen.getByText("Yandex").closest("button")).toBeEnabled()
				expect(screen.getByText("VK").closest("button")).toBeEnabled()
			})
		})
	})

	it("переключение Sign In → Sign Up сбрасывает social loading", async () => {
		await withMockLocation(async () => {
			renderModal()
			await act(async () => {
				acceptAgreements()
			})
			await act(async () => {
				fireEvent.click(screen.getByText("Yandex"))
			})

			await act(async () => {
				fireEvent.click(screen.getByTestId("auth-tab-signup"))
			})
			await act(async () => {
				acceptAgreements()
			})
			await waitFor(() => {
				expect(screen.getByText("Yandex").closest("button")).toBeEnabled()
				expect(screen.getByText("VK").closest("button")).toBeEnabled()
			})
		})
	})

	it("показывает форму Forgotten Password при клике на ссылку", () => {
		renderModal()
		fireEvent.click(screen.getByText("Forgot password?"))
		expect(screen.getByRole("heading", { name: "Forgot Password" })).toBeInTheDocument()
	})
})