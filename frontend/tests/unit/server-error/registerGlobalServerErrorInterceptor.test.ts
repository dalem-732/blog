import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { setGlobalServerError } from "@/app/store/globalServerErrorSlice"

const mockDispatch = vi.fn()

vi.mock("@/app/store/config", () => ({
	store: {
		dispatch: (...args: unknown[]) => mockDispatch(...args),
		getState: () => ({}),
	},
}))

const { registerGlobalServerErrorInterceptor } = await import("@/shared/api/registerGlobalServerErrorInterceptor")

const createRejectingAdapter = (status: number) => (config: InternalAxiosRequestConfig) => {
	const requestConfig = config
	const response = {
		status,
		statusText: String(status),
		data: { detail: "error" },
		headers: {},
		config: requestConfig,
	}

	return Promise.reject(
		new AxiosError("Request failed", AxiosError.ERR_BAD_RESPONSE, requestConfig, {}, response),
	)
}

const createClient = (status: number) => {
	const client = axios.create({
		baseURL: "http://localhost",
		adapter: createRejectingAdapter(status),
	})
	registerGlobalServerErrorInterceptor(client)
	return client
}

describe("registerGlobalServerErrorInterceptor", () => {
	beforeEach(() => {
		mockDispatch.mockClear()
	})

	it("dispatches setGlobalServerError on HTTP 500", async () => {
		const client = createClient(500)

		await expect(client.get("/posts")).rejects.toMatchObject({ response: { status: 500 } })
		expect(mockDispatch).toHaveBeenCalledTimes(1)
		expect(mockDispatch).toHaveBeenCalledWith(setGlobalServerError())
	})

	it("does not dispatch on HTTP 404", async () => {
		const client = createClient(404)

		await expect(client.get("/posts")).rejects.toMatchObject({ response: { status: 404 } })
		expect(mockDispatch).not.toHaveBeenCalled()
	})

	it("does not dispatch on HTTP 500 when skipGlobalServerError is set", async () => {
		const client = createClient(500)

		await expect(client.get("/auth/login", { skipGlobalServerError: true })).rejects.toMatchObject({
			response: { status: 500 },
		})
		expect(mockDispatch).not.toHaveBeenCalled()
	})

	it("does not clear global error on successful response", async () => {
		const client = axios.create({
			baseURL: "http://localhost",
			adapter: (config) =>
				Promise.resolve({
					data: [],
					status: 200,
					statusText: "OK",
					headers: {},
					config,
				}),
		})
		registerGlobalServerErrorInterceptor(client)

		await client.get("/posts")

		expect(mockDispatch).not.toHaveBeenCalled()
	})
})
