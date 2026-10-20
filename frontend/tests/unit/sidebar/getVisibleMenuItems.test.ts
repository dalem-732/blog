import { describe, expect, it } from "vitest"
import { getVisibleMenuItems } from "@/widgets/sidebar/items"

describe("getVisibleMenuItems", () => {
	it("guest sees Home, Help only", () => {
		const labels = getVisibleMenuItems(false).map((item) => item.label)

		expect(labels).toEqual(["Home", "Help"])
	})

	it("authenticated user sees all menu items", () => {
		const labels = getVisibleMenuItems(true).map((item) => item.label)

		expect(labels).toEqual(["Home", "Saved", "Settings", "Help"])
	})
})