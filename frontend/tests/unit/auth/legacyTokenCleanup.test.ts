import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { clearLegacyLocalStorageToken } from "@/features/auth/model/legacyTokenCleanup"

// Self-contained localStorage mock (Map-backed), stubbed per test.
// Independent of the project's global setupTests.ts localStorage stub,
// so the test stays green regardless of which environment wins.
const createLocalStorageMock = () => {
	const store = new Map<string, string>()
	return {
		getItem: vi.fn((key: string) => store.get(key) ?? null),
		setItem: vi.fn((key: string, value: string) => {
			store.set(key, value)
		}),
		removeItem: vi.fn((key: string) => {
			store.delete(key)
		}),
		clear: vi.fn(() => {
			store.clear()
		}),
	}
}

describe("clearLegacyLocalStorageToken", () => {
	beforeEach(() => {
		vi.stubGlobal("localStorage", createLocalStorageMock())
	})

	afterEach(() => {
		vi.unstubAllGlobals()
		vi.restoreAllMocks()
	})

	it("removes the legacy 'token' key", () => {
		localStorage.setItem("token", "eyJlegacy")
		clearLegacyLocalStorageToken()
		expect(localStorage.getItem("token")).toBeNull()
	})

	it("is a no-op when the key is absent", () => {
		clearLegacyLocalStorageToken()
		expect(localStorage.getItem("token")).toBeNull()
	})

	it("does not touch unrelated keys (settings, editor autosave)", () => {
		localStorage.setItem("user-settings:u1", "{}")
		localStorage.setItem("smde_MyUniqueID", "x")
		localStorage.setItem("postlink-editor-new", "draft")
		localStorage.setItem("token", "eyJlegacy")

		clearLegacyLocalStorageToken()

		expect(localStorage.getItem("user-settings:u1")).toBe("{}")
		expect(localStorage.getItem("smde_MyUniqueID")).toBe("x")
		expect(localStorage.getItem("postlink-editor-new")).toBe("draft")
		expect(localStorage.getItem("token")).toBeNull()
	})

	it("swallows localStorage errors (private mode / disabled storage)", () => {
		vi.stubGlobal("localStorage", {
			getItem: () => {
				throw new Error("denied")
			},
			setItem: () => {},
			removeItem: () => {},
			clear: () => {},
		})

		expect(() => clearLegacyLocalStorageToken()).not.toThrow()
	})
})
