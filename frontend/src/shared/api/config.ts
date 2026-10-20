// src/shared/api/config.ts
import axios from "axios"

export const BASE_URL = import.meta.env.VITE_BASE_URL ?? "http://localhost:8000"

const config = {
	baseURL: BASE_URL,
	withCredentials: true,
	timeout: 15_000,
	headers: {
		"Content-Type": "application/json",
		Accept: "application/json",
	},
}

export const publicApi = axios.create(config)
export const privateApi = axios.create(config)

export class SessionExpiredError extends Error {
	constructor() {
		super("Session expired - token refresh failed")
		this.name = "SessionExpiredError"
	}
}

let refreshPromise: Promise<boolean> | null = null

const refreshSession = async (): Promise<boolean> => {
	try {
		await axios.post(
			`${BASE_URL}/auth/refresh`,
			{},
			{
				withCredentials: true,
				timeout: 15_000,
			},
		)
		return true
	} catch {
		return false
	}
}

const acquireRefreshedSession = async (): Promise<void> => {
	refreshPromise ??= refreshSession().finally(() => {
		refreshPromise = null
	})

	const ok = await refreshPromise
	if (!ok) {
		throw new SessionExpiredError()
	}
}

privateApi.interceptors.response.use(
	(response) => response,
	async (error) => {
		const originalRequest = error.config
		const shouldRefresh
			= error.response?.status === 401 && originalRequest && !originalRequest._retry

		if (!shouldRefresh) {
			throw error
		}

		originalRequest._retry = true

		await acquireRefreshedSession()
		return privateApi(originalRequest)
	},
)

publicApi.interceptors.request.use(
	(config) => config,
	(error) => {
		if (error.response) {
			console.error("Response error", {
				status: error.response.status,
				data: error.response.data,
			})
		} else if (error.request) {
			console.error("Request error", error.request)
		} else {
			console.error("Error", error.message)
		}
		throw error
	},
)