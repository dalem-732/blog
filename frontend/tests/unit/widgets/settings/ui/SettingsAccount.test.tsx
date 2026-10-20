// tests/unit/widgets/settings/ui/SettingsAccount.test.tsx
import { vi } from "vitest"
import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { render, screen, waitFor, cleanup, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Provider } from "react-redux"
import { configureStore } from "@reduxjs/toolkit"
import { MemoryRouter } from "react-router"
import { SettingsAccount } from "@/widgets/settings/ui/SettingsAccount"
import { privateApi } from "@/shared/api/config"
import { type AxiosResponse, type InternalAxiosRequestConfig } from "axios"
import type { IUser } from "@/entities/user/model/types"

const mockUserWithPassword: IUser = {
	id: "1",
	email: "user@example.com",
	username: "user",
	has_password: true,
	avatar_url: "",
	role: "user",
	is_verified: true,
	created_at: "2021-01-01",
}

const mockUserWithoutPassword: IUser = {
	...mockUserWithPassword,
	has_password: false,
}

type MockAxiosResponse<T = unknown> = Partial<AxiosResponse<T>> & {
	config: InternalAxiosRequestConfig
}

describe("SettingsAccount", () => {
	afterEach(cleanup)

	const renderWithStore = (user: IUser | null) => {
		const store = configureStore({
			reducer: {
				user: () => ({ user, isLoading: false, isError: null }),
				auth: () => ({}),
			},
			middleware: (getDefaultMiddleware) => getDefaultMiddleware(),
		})
		return render(
			<Provider store={store}>
				<MemoryRouter>
					<SettingsAccount />
				</MemoryRouter>
			</Provider>
		)
	}

	beforeEach(() => {
		vi.clearAllMocks()
	})

	const openAccordion = async (title: string): Promise<HTMLElement> => {
		const buttons = screen.getAllByRole("button", { name: title })
		const headerButton = buttons[0]
		await userEvent.click(headerButton)

		const accordionContainer = headerButton.closest(".group") as HTMLElement
		if (!accordionContainer) {
			throw new Error(`Accordion container not found for title "${title}"`)
		}

		await waitFor(() => {
			const form = accordionContainer.querySelector("form")
			expect(form).toBeTruthy()
		})

		return accordionContainer
	}

	it("renders Change Password for user with password", () => {
		renderWithStore(mockUserWithPassword)
		const [button] = screen.getAllByRole("button", { name: "Change Password" })
		expect(button).toBeTruthy()
	})

	it("renders Set Password for user without password", () => {
		renderWithStore(mockUserWithoutPassword)
		const [button] = screen.getAllByRole("button", { name: "Set Password" })
		expect(button).toBeTruthy()
	})

	it("shows current password field when has_password is true", async () => {
		renderWithStore(mockUserWithPassword)
		const container = await openAccordion("Change Password")
		const currentInput = within(container).getByPlaceholderText("Current Password")
		expect(currentInput).toBeTruthy()
	})

	it("hides current password field when has_password is false", async () => {
		renderWithStore(mockUserWithoutPassword)
		const container = await openAccordion("Set Password")
		const currentInput = within(container).queryByPlaceholderText("Current Password")
		expect(currentInput).toBeFalsy()
	})

	it("dispatches changePassword when has_password is true", async () => {
		const mockResponse: MockAxiosResponse<{ detail: string }> = {
			data: { detail: "Password changed" },
			status: 200,
			statusText: "OK",
			headers: {},
			config: {} as InternalAxiosRequestConfig,
		}
		const putSpy = vi.spyOn(privateApi, "put").mockResolvedValue(mockResponse as AxiosResponse)

		renderWithStore(mockUserWithPassword)
		const container = await openAccordion("Change Password")

		const currentInput = within(container).getByPlaceholderText("Current Password")
		const passwordInput = within(container).getByPlaceholderText("New Password")
		const confirmInput = within(container).getByPlaceholderText("Confirm")

		await userEvent.type(currentInput, "oldpass")
		await userEvent.type(passwordInput, "NewPass123!$")
		await userEvent.type(confirmInput, "NewPass123!$")

		const submitButton = within(container).getByRole("button", { name: "Update Password" })
		await userEvent.click(submitButton)

		await waitFor(() => {
			expect(putSpy).toHaveBeenCalledWith(
				"/users/me/password",
				{
					current_password: "oldpass",
					new_password: "NewPass123!$",
					confirm_password: "NewPass123!$",
				},
				expect.objectContaining({ skipGlobalServerError: true })
			)
		})

		await waitFor(() => {
			expect(screen.getByText("Password updated successfully!")).toBeTruthy()
		})
	})

	it("dispatches setPassword when has_password is false", async () => {
		const putSpy = vi.spyOn(privateApi, "put").mockResolvedValue({
			data: { detail: "Password set" },
			status: 200,
			statusText: "OK",
			headers: {},
			config: {} as InternalAxiosRequestConfig,
		} as AxiosResponse)

		const getSpy = vi.spyOn(privateApi, "get").mockResolvedValue({
			data: { ...mockUserWithoutPassword, has_password: true },
			status: 200,
			statusText: "OK",
			headers: {},
			config: {} as InternalAxiosRequestConfig,
		} as AxiosResponse)

		renderWithStore(mockUserWithoutPassword)
		const container = await openAccordion("Set Password")

		const passwordInput = within(container).getByPlaceholderText("New Password")
		const confirmInput = within(container).getByPlaceholderText("Confirm")

		await userEvent.type(passwordInput, "NewPass123!$")
		await userEvent.type(confirmInput, "NewPass123!$")

		const form = container.querySelector("form") as HTMLFormElement
		expect(form).toBeTruthy()
		const submitBtn = form.querySelector('button[type="submit"]') as HTMLButtonElement
		expect(submitBtn).toBeTruthy()
		await waitFor(() => expect(submitBtn).toBeEnabled())

		form.requestSubmit()

		await waitFor(() => {
			expect(putSpy).toHaveBeenCalledWith(
				"/users/me/set-password",
				{
					new_password: "NewPass123!$",
					confirm_password: "NewPass123!$",
				},
				expect.objectContaining({ skipGlobalServerError: true })
			)
		})

		await waitFor(() => {
			expect(getSpy).toHaveBeenCalledWith("/users/me")
		})

		await waitFor(() => {
			expect(screen.getByText("Password set successfully!")).toBeTruthy()
		}, { timeout: 3000 })
	})

	it("shows success message after password update", async () => {
		const putSpy = vi.spyOn(privateApi, "put").mockResolvedValue({
			data: { detail: "Password changed" },
			status: 200,
			statusText: "OK",
			headers: {},
			config: {} as InternalAxiosRequestConfig,
		} as AxiosResponse)

		renderWithStore(mockUserWithPassword)
		const container = await openAccordion("Change Password")

		const currentInput = within(container).getByPlaceholderText("Current Password")
		const passwordInput = within(container).getByPlaceholderText("New Password")
		const confirmInput = within(container).getByPlaceholderText("Confirm")

		await userEvent.type(currentInput, "oldpass")
		await userEvent.type(passwordInput, "NewPass123!$")
		await userEvent.type(confirmInput, "NewPass123!$")

		const submitButton = within(container).getByRole("button", { name: "Update Password" })
		await userEvent.click(submitButton)

		await waitFor(() => {
			expect(putSpy).toHaveBeenCalled()
			expect(screen.getByText("Password updated successfully!")).toBeTruthy()
		})
	})

	it("shows error message on setPassword failure", async () => {
		// Мокаем ошибку с пустым detail, чтобы mapPasswordChangeApiError вернул fallback
		const putSpy = vi.spyOn(privateApi, "put").mockRejectedValue({
			isAxiosError: true,
			response: { data: {}, status: 500 },
		})

		renderWithStore(mockUserWithoutPassword)
		const container = await openAccordion("Set Password")

		const passwordInput = within(container).getByPlaceholderText("New Password")
		const confirmInput = within(container).getByPlaceholderText("Confirm")

		await userEvent.type(passwordInput, "NewPass123!$")
		await userEvent.type(confirmInput, "NewPass123!$")

		const form = container.querySelector("form") as HTMLFormElement
		expect(form).toBeTruthy()
		const submitBtn = form.querySelector('button[type="submit"]') as HTMLButtonElement
		expect(submitBtn).toBeTruthy()
		await waitFor(() => expect(submitBtn).toBeEnabled())

		form.requestSubmit()

		await waitFor(() => {
			expect(putSpy).toHaveBeenCalled()
		})

		await waitFor(() => {
			expect(screen.getByText("Failed to update password. Please try again.")).toBeInTheDocument()
		}, { timeout: 3000 })
	})
})