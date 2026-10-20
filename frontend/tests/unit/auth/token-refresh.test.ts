// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest"
import type { AxiosResponse, InternalAxiosRequestConfig } from "axios"

const { mockAxiosPost } = vi.hoisted(() => ({
	mockAxiosPost: vi.fn(),
}))

vi.mock("axios", async (importOriginal) => {
	const actual = await importOriginal<typeof import("axios")>()
	const axiosDefault = actual.default

	return {
		...actual,
		default: Object.assign(
			(...args: Parameters<typeof axiosDefault>) => axiosDefault(...args),
			axiosDefault,
			{
				create: (...args: Parameters<typeof axiosDefault.create>) => axiosDefault.create(...args),
				post: (...args: Parameters<typeof axiosDefault.post>) => mockAxiosPost(...args),
			}
		),
	}
})

// ✅ Используем importOriginal для частичного мока @/shared/api/config
vi.mock("@/shared/api/config", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/shared/api/config")>()
	return {
		...actual,
		privateApi: {
			...actual.privateApi,
		},
		publicApi: {
			...actual.publicApi,
		},
	}
})

type ApiModule = typeof import("@/shared/api/config")

const create401Error = (config: InternalAxiosRequestConfig) => {
	const error = new Error("Unauthorized") as Error & {
		config: InternalAxiosRequestConfig;
		response: {
			status: number;
			statusText: string;
			data: unknown;
			headers: Record<string, never>;
			config: InternalAxiosRequestConfig;
		};
	}

	error.config = config
	error.response = {
		status: 401,
		statusText: "Unauthorized",
		data: { detail: "Unauthorized" },
		headers: {},
		config,
	}

	return error
}

// Сессия — HttpOnly cookie на бэке. Клиент не читает и не хранит тело
// ответа /auth/refresh, ему важен только сам факт успеха/провала запроса.
const mockRefreshSuccess = () => {
	mockAxiosPost.mockResolvedValue({
		data: {},
		status: 200,
		statusText: "OK",
		headers: {},
		config: {},
	})
}

const mockOkResponse = (config: InternalAxiosRequestConfig, data: unknown): AxiosResponse => ({
	data,
	status: 200,
	statusText: "OK",
	headers: {},
	config,
})

let privateApi: ApiModule["privateApi"]
let publicApi: ApiModule["publicApi"]
let SessionExpiredError: ApiModule["SessionExpiredError"]

const loadApiModule = async () => {
	vi.resetModules()
	const mod = await import("@/shared/api/config")
	privateApi = mod.privateApi
	publicApi = mod.publicApi
	SessionExpiredError = mod.SessionExpiredError
}

describe("Token Refresh Logic (cookie-only session)", () => {
	beforeEach(async () => {
		mockAxiosPost.mockReset()
		await loadApiModule()
	})

	it("SessionExpiredError — экземпляр Error с ожидаемым именем", () => {
		const error = new SessionExpiredError()
		expect(error).toBeInstanceOf(Error)
		expect(error.name).toBe("SessionExpiredError")
		expect(error.message).toContain("token refresh failed")
	})

	it("при 401 делает refresh по cookie и повторяет запрос без Authorization header", async () => {
		let requestCount = 0

		privateApi.defaults.adapter = async (config) => {
			requestCount += 1
			if (requestCount === 1) {
				throw create401Error(config)
			}

			// Никакого Authorization — сессия едет исключительно в cookie
			// (withCredentials), клиент не подставляет заголовок вручную.
			expect(config.headers.Authorization).toBeUndefined()
			return mockOkResponse(config, { id: "user-1" })
		}

		mockRefreshSuccess()

		const response = await privateApi.get("/users/me")

		expect(response.data).toEqual({ id: "user-1" })
		expect(mockAxiosPost).toHaveBeenCalledTimes(1)
	})

	it("refresh-запрос идёт с withCredentials, чтобы cookie ушла и вернулась", async () => {
		// Adapter всегда отдаёт 401. После УСПЕШНОГО refresh запрос повторяется,
		// снова получает 401, но _retry уже true — интерсептор пробрасывает
		// 401, а не SessionExpiredError (последний бывает только при провале
		// самого refresh — см. тест «при неуспешном refresh»).
		privateApi.defaults.adapter = async (config) => {
			throw create401Error(config)
		}

		mockRefreshSuccess()

		await expect(privateApi.get("/users/me")).rejects.toMatchObject({
			response: { status: 401 },
		})
		// mockAxiosPost сам по себе ничего не знает про cookies — здесь
		// важно, что refresh-вызов вообще произошёл ровно один раз с ожидаемым URL.
		expect(mockAxiosPost).toHaveBeenCalledWith(
			expect.stringContaining("/auth/refresh"),
			{},
			expect.objectContaining({ withCredentials: true }),
		)
	})

	it("при неуспешном refresh выбрасывает SessionExpiredError", async () => {
		mockAxiosPost.mockRejectedValue(new Error("refresh failed"))

		privateApi.defaults.adapter = async (config) => {
			throw create401Error(config)
		}

		await expect(privateApi.get("/users/me")).rejects.toBeInstanceOf(SessionExpiredError)
		expect(mockAxiosPost).toHaveBeenCalledTimes(1)
	})

	it("параллельные 401 используют один refresh-запрос", async () => {
		let requestCount = 0

		privateApi.defaults.adapter = async (config) => {
			requestCount += 1
			if (requestCount <= 2) {
				throw create401Error(config)
			}

			return mockOkResponse(config, { ok: true })
		}

		mockAxiosPost.mockImplementation(
			() =>
				new Promise((resolve) => {
					setTimeout(() => {
						resolve({
							data: {},
							status: 200,
							statusText: "OK",
							headers: {},
							config: {},
						})
					}, 30)
				})
		)

		const [first, second] = await Promise.all([
			privateApi.get("/users/me"),
			privateApi.get("/posts/1"),
		])

		expect(first.data).toEqual({ ok: true })
		expect(second.data).toEqual({ ok: true })
		expect(mockAxiosPost).toHaveBeenCalledTimes(1)
	})

	it("флаг _retry предотвращает повторный refresh при втором 401", async () => {
		privateApi.defaults.adapter = async (config) => {
			throw create401Error(config)
		}

		mockRefreshSuccess()

		await expect(privateApi.get("/users/me")).rejects.toMatchObject({
			response: { status: 401 },
		})
		expect(mockAxiosPost).toHaveBeenCalledTimes(1)
	})

	it("publicApi не вызывает refresh при 401", async () => {
		publicApi.defaults.adapter = async (config) => {
			throw create401Error(config)
		}

		await expect(publicApi.get("/posts")).rejects.toMatchObject({
			response: { status: 401 },
		})
		expect(mockAxiosPost).not.toHaveBeenCalled()
	})
})
