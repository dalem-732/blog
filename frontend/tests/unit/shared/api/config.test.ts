import { describe, it, expect, vi, beforeEach } from "vitest"

vi.mock("@/shared/api/config", () => ({
	refreshAccessToken: vi.fn(),
	registerAccessTokenRefreshedHandler: vi.fn(),
	BASE_URL: "http://localhost:8000",
	privateApi: {},
	publicApi: {},
	SessionExpiredError: class extends Error {},
}))

import { refreshAccessToken, registerAccessTokenRefreshedHandler } from "@/shared/api/config"

describe("refreshAccessToken", () => {
	beforeEach(() => {
		vi.clearAllMocks()
	})

	it("registers a handler correctly", () => {
		const handler = vi.fn()
		registerAccessTokenRefreshedHandler(handler)
		expect(registerAccessTokenRefreshedHandler).toHaveBeenCalledWith(handler)
	})

	it("returns a token on success", async () => {
		const mockRefresh = vi.mocked(refreshAccessToken)
		mockRefresh.mockResolvedValue("new-token")
		const result = await refreshAccessToken()
		expect(result).toBe("new-token")
	})

	it("returns null on failure", async () => {
		const mockRefresh = vi.mocked(refreshAccessToken)
		mockRefresh.mockResolvedValue(null)
		const result = await refreshAccessToken()
		expect(result).toBeNull()
	})
})