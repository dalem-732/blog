// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest"
import { render, screen, fireEvent, cleanup } from "@testing-library/react"
import { Provider } from "react-redux"
import { configureStore } from "@reduxjs/toolkit"
import { SocialLoginButton } from "@/features/auth/ui/social-login/SocialLoginButton"
import { authReducer } from "@/features/auth/model/slice"

describe("SocialLoginButton", () => {
	afterEach(cleanup)

	const renderWithStore = (label?: string, disabled?: boolean) => {
		const store = configureStore({
			reducer: { auth: authReducer },
			middleware: (getDefaultMiddleware) => getDefaultMiddleware(),
		})
		return render(
			<Provider store={store}>
				<SocialLoginButton
					provider="yandex"
					label={label}
					disabled={disabled}
				/>
			</Provider>
		)
	}

	it("renders the button with default label", () => {
		renderWithStore()
		expect(screen.getByText("Continue with Yandex")).toBeTruthy()
	})

	it("renders custom label", () => {
		renderWithStore("Sign in via Yandex")
		expect(screen.getByText("Sign in via Yandex")).toBeTruthy()
	})

	it("dispatches startSocialLogin on click", () => {
		const originalLocation = window.location
		Object.defineProperty(window, "location", {
			value: { href: "" },
			writable: true,
		})

		renderWithStore()
		const button = screen.getByRole("button", { name: "Continue with Yandex" })
		fireEvent.click(button)

		expect(window.location.href).toBe("http://localhost:8000/auth/oauth/yandex/start")

		Object.defineProperty(window, "location", {
			value: originalLocation,
		})
	})

	it("is disabled when disabled prop is true", () => {
		renderWithStore(undefined, true)
		const button = screen.getByRole("button", { name: "Continue with Yandex" })
		expect(button).toHaveProperty("disabled", true)
	})
})