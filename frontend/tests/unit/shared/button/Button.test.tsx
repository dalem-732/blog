import { afterEach, describe, expect, it } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"
import { Button } from "@/shared/button"

afterEach(cleanup)

describe("Button", () => {
	it("растёт вместе с текстом вместо фиксированной ширины и высоты", () => {
		render(<Button>Редактировать</Button>)
		const button = screen.getByRole("button", { name: "Редактировать" })

		expect(button.className).toContain("w-fit")
		expect(button.className).toContain("min-w-35")
		expect(button.className).toContain("max-w-full")
		expect(button.className).toContain("h-auto")
		expect(button.className).toContain("px-3")
		expect(button.className).not.toMatch(/(?:^|\s)w-35(?:\s|$)/)
	})

	it("не задаёт min-width, когда кнопка на всю ширину", () => {
		render(<Button fullWidth>Сохранить черновик</Button>)
		const button = screen.getByRole("button", { name: "Сохранить черновик" })

		expect(button.className).toContain("w-full")
		expect(button.className).toContain("min-w-0")
		expect(button.className).not.toContain("min-w-35")
	})
})
