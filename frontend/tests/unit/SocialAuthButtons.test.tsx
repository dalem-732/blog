// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from "vitest"
import { cleanup, render, screen, fireEvent } from "@testing-library/react"
import { SocialAuthButtons } from "@/features/auth/ui/social-buttons/SocialAuthButtons"

afterEach(cleanup)

describe("SocialAuthButtons", () => {
	it("рендерит кнопки Yandex и VK", () => {
		render(
			<SocialAuthButtons
				onYandexClick={() => {}}
				onVKClick={() => {}}
			/>
		)
		// Берём первую кнопку Yandex (их может быть несколько)
		const yandexButtons = screen.getAllByRole("button", { name: /Yandex/i })
		expect(yandexButtons.length).toBeGreaterThan(0)
		expect(yandexButtons[0]).toBeInTheDocument()
		const vkButtons = screen.getAllByRole("button", { name: /VK/i })
		expect(vkButtons.length).toBeGreaterThan(0)
		expect(vkButtons[0]).toBeInTheDocument()
	})

	it("вызывает onYandexClick при клике", () => {
		const onYandexClick = vi.fn()
		render(
			<SocialAuthButtons
				onYandexClick={onYandexClick}
				onVKClick={() => {}}
			/>
		)
		const yandexButtons = screen.getAllByRole("button", { name: /Yandex/i })
		fireEvent.click(yandexButtons[0])
		expect(onYandexClick).toHaveBeenCalledTimes(1)
	})

	it("вызывает onVKClick при клике", () => {
		const onVKClick = vi.fn()
		render(
			<SocialAuthButtons
				onYandexClick={() => {}}
				onVKClick={onVKClick}
			/>
		)
		const vkButtons = screen.getAllByRole("button", { name: /VK/i })
		fireEvent.click(vkButtons[0])
		expect(onVKClick).toHaveBeenCalledTimes(1)
	})

	it("кнопки disabled при isLoading=true", () => {
		render(
			<SocialAuthButtons
				onYandexClick={() => {}}
				onVKClick={() => {}}
				isLoading={true}
			/>
		)
		const yandexButtons = screen.getAllByRole("button", { name: /Yandex/i })
		expect(yandexButtons[0]).toBeDisabled()
		const vkButtons = screen.getAllByRole("button", { name: /VK/i })
		expect(vkButtons[0]).toBeDisabled()
	})

	it("кнопки disabled при disabled=true", () => {
		render(
			<SocialAuthButtons
				onYandexClick={() => {}}
				onVKClick={() => {}}
				disabled={true}
			/>
		)
		const yandexButtons = screen.getAllByRole("button", { name: /Yandex/i })
		expect(yandexButtons[0]).toBeDisabled()
		const vkButtons = screen.getAllByRole("button", { name: /VK/i })
		expect(vkButtons[0]).toBeDisabled()
	})
})