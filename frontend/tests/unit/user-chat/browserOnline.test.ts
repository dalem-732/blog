import { describe, it, expect, afterEach } from "vitest"
import { isBrowserOnline } from "@/entities/user-chat/model/browserOnline"

describe("isBrowserOnline", () => {
	afterEach(() => {
		Object.defineProperty(navigator, "onLine", {
			configurable: true,
			enumerable: true,
			value: true,
			writable: true,
		})
	})

	it("is true by default in jsdom", () => {
		expect(isBrowserOnline()).toBe(true)
	})

	it("is false when navigator.onLine is false", () => {
		Object.defineProperty(navigator, "onLine", {
			configurable: true,
			enumerable: true,
			value: false,
			writable: true,
		})
		expect(isBrowserOnline()).toBe(false)
	})
})
