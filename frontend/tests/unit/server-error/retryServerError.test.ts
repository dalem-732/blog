import { AxiosError, type InternalAxiosRequestConfig } from "axios"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { clearGlobalServerError } from "@/app/store/globalServerErrorSlice"

const mockDispatch = vi.fn()
const mockReload = vi.fn()

vi.mock("@/app/store/config", () => ({
	store: {
		dispatch: (...args: unknown[]) => mockDispatch(...args),
		getState: () => ({}),
	},
}))

vi.stubGlobal("location", { reload: mockReload })

const { isHttpServerError, retryServerError } = await import("@/shared/server-error/retryServerError")

const mockConfig = { url: "/posts", headers: {} } as InternalAxiosRequestConfig

describe("isHttpServerError", () => {
	it("returns true for axios 500", () => {
		const error = new AxiosError(
			"Server error",
			AxiosError.ERR_BAD_RESPONSE,
			mockConfig,
			{},
			{ status: 500, statusText: "ISE", data: {}, headers: {}, config: mockConfig },
		)

		expect(isHttpServerError(error)).toBe(true)
	})

	it("returns false for non-axios errors and other statuses", () => {
		expect(isHttpServerError(new Error("fail"))).toBe(false)

		const error404 = new AxiosError(
			"Not found",
			AxiosError.ERR_BAD_RESPONSE,
			mockConfig,
			{},
			{ status: 404, statusText: "Not Found", data: {}, headers: {}, config: mockConfig },
		)
		expect(isHttpServerError(error404)).toBe(false)
	})
})

describe("retryServerError", () => {
	beforeEach(() => {
		mockDispatch.mockClear()
		mockReload.mockClear()
	})

	it("clears global error and reloads the page", () => {
		retryServerError()

		expect(mockDispatch).toHaveBeenCalledTimes(1)
		expect(mockDispatch).toHaveBeenCalledWith(clearGlobalServerError())
		expect(mockReload).toHaveBeenCalledTimes(1)
	})
})
