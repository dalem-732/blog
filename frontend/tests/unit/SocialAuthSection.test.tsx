// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from "vitest"
import { cleanup, render, screen, fireEvent, act } from "@testing-library/react"
import { SocialAuthSection } from "@/features/auth/ui/social-buttons/SocialAuthSection"

afterEach(cleanup)

describe("SocialAuthSection", () => {
	const renderSection = (props?: {
		showAgreements?: boolean
		isLoading?: boolean
		onYandexClick?: () => void
		onVKClick?: () => void
	}) => {
		const onYandexClick = props?.onYandexClick ?? vi.fn()
		const onVKClick = props?.onVKClick ?? vi.fn()
		render(
			<SocialAuthSection
				onYandexClick={onYandexClick}
				onVKClick={onVKClick}
				isLoading={props?.isLoading}
				showAgreements={props?.showAgreements}
			/>,
		)
		return { onYandexClick, onVKClick }
	}

	const acceptAgreements = () => {
		const privacyCheckboxes = screen.getAllByRole("checkbox", { name: /Privacy Policy/i })
		if (privacyCheckboxes.length > 0) fireEvent.click(privacyCheckboxes[0])
		const termsCheckboxes = screen.getAllByRole("checkbox", { name: /Terms of Service/i })
		if (termsCheckboxes.length > 0) fireEvent.click(termsCheckboxes[0])
	}

	it("показывает divider, кнопки и галочки; кнопки disabled без согласий", () => {
		renderSection()
		expect(screen.getByText("or continue with")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: /Yandex/i })).toBeDisabled()
		expect(screen.getByRole("button", { name: /VK/i })).toBeDisabled()
		expect(screen.getAllByRole("checkbox", { name: /Privacy Policy/i }).length).toBeGreaterThan(0)
		expect(screen.getAllByRole("checkbox", { name: /Terms of Service/i }).length).toBeGreaterThan(0)
	})

	it("без showAgreements не рендерит галочки и не блокирует кнопки", () => {
		const { onYandexClick } = renderSection({ showAgreements: false })
		expect(screen.queryByRole("checkbox", { name: /Privacy Policy/i })).not.toBeInTheDocument()
		expect(screen.queryByRole("checkbox", { name: /Terms of Service/i })).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: /Yandex/i })).toBeEnabled()
		fireEvent.click(screen.getByRole("button", { name: /Yandex/i }))
		expect(onYandexClick).toHaveBeenCalledTimes(1)
	})

	it("одна галочка не включает кнопки", () => {
		renderSection()
		const privacyCheckboxes = screen.getAllByRole("checkbox", { name: /Privacy Policy/i })
		if (privacyCheckboxes.length > 0) fireEvent.click(privacyCheckboxes[0])
		expect(screen.getByRole("button", { name: /Yandex/i })).toBeDisabled()
		expect(screen.getByRole("button", { name: /VK/i })).toBeDisabled()
	})

	it("после обеих галочек кнопки активны и вызывают handlers", () => {
		const { onYandexClick, onVKClick } = renderSection()
		act(() => {
			acceptAgreements()
		})
		expect(screen.getByRole("button", { name: /Yandex/i })).toBeEnabled()
		expect(screen.getByRole("button", { name: /VK/i })).toBeEnabled()

		fireEvent.click(screen.getByRole("button", { name: /Yandex/i }))
		fireEvent.click(screen.getByRole("button", { name: /VK/i }))
		expect(onYandexClick).toHaveBeenCalledTimes(1)
		expect(onVKClick).toHaveBeenCalledTimes(1)
	})

	it("isLoading держит кнопки disabled даже после согласий", () => {
		renderSection({ isLoading: true })
		act(() => {
			acceptAgreements()
		})
		expect(screen.getByRole("button", { name: /Yandex/i })).toBeDisabled()
		expect(screen.getByRole("button", { name: /VK/i })).toBeDisabled()
	})

	it("галочки идут после кнопок в DOM", () => {
		renderSection()
		const yandex = screen.getByRole("button", { name: /Yandex/i })
		const privacyCheckboxes = screen.getAllByRole("checkbox", { name: /Privacy Policy/i })
		const privacy = privacyCheckboxes[0]
		expect(yandex.compareDocumentPosition(privacy) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
	})
})