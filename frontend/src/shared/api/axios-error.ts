import axios from "axios"

type ApiErrorBody = {
	detail?: unknown
}

export const normalizeApiErrorDetail = (value: unknown): string => {
	if (typeof value === "string") {
		return value
	}
	if (typeof value === "number" || typeof value === "boolean") {
		return String(value)
	}
	if (Array.isArray(value)) {
		return value.map(normalizeApiErrorDetail).filter(Boolean).join(" ")
	}
	if (value && typeof value === "object") {
		const record = value as Record<string, unknown>
		if (typeof record.msg === "string") {
			return record.msg
		}
		if (typeof record.detail === "string") {
			return record.detail
		}
		return Object.values(record).map(normalizeApiErrorDetail).filter(Boolean).join(" ")
	}
	return ""
}

export const getAxiosErrorStatus = (error: unknown): number | undefined => {
	if (!axios.isAxiosError<ApiErrorBody>(error)) {
		return undefined
	}

	return error.response?.status
}

export const getAxiosErrorDetail = (error: unknown, fallback: string): string => {
	if (!axios.isAxiosError<ApiErrorBody>(error)) {
		return fallback
	}

	const normalized = normalizeApiErrorDetail(error.response?.data?.detail).trim()
	return normalized || fallback
}
