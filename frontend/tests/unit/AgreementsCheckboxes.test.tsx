// @vitest-environment jsdom
import { describe, it, expect } from "vitest"
import { render, screen } from "@testing-library/react"
import { FormProvider, useForm } from "react-hook-form"
import { AgreementsCheckboxes } from "@/features/auth/ui/agreements/AgreementsCheckboxes"

const TestWrapper = ({ children }: { children: React.ReactNode }) => {
	const methods = useForm()
	return <FormProvider {...methods}>{children}</FormProvider>
}

describe("AgreementsCheckboxes", () => {
	it("рендерит два чекбокса с правильными ссылками", () => {
		render(
			<TestWrapper>
				<AgreementsCheckboxes />
			</TestWrapper>
		)

		const privacyCheckbox = screen.getByLabelText(/Privacy Policy/i)
		const termsCheckbox = screen.getByLabelText(/Terms of Service/i)

		expect(privacyCheckbox).toBeInTheDocument()
		expect(termsCheckbox).toBeInTheDocument()

		const privacyLink = screen.getByRole("link", { name: "Privacy Policy" })
		const termsLink = screen.getByRole("link", { name: "Terms of Service" })

		expect(privacyLink).toHaveAttribute("href", "/privacy")
		expect(privacyLink).toHaveAttribute("target", "_blank")
		expect(termsLink).toHaveAttribute("href", "/terms")
		expect(termsLink).toHaveAttribute("target", "_blank")
	})
})