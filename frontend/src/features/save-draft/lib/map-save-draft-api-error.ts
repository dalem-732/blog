import { getAxiosErrorDetail, getAxiosErrorStatus } from "@/shared/api/axios-error"

export const SAVE_DRAFT_ERROR_FALLBACK = "Failed to save draft. Please try again."

const containsCyrillic = (text: string) => /[а-яА-ЯёЁ]/.test(text)

export const mapSaveDraftApiError = (error: unknown): string => {
	const status = getAxiosErrorStatus(error)
	const detail = getAxiosErrorDetail(error, "").trim()
	const lower = detail.toLowerCase()

	if (status === 403 || lower.includes("not enough permissions") || lower.includes("нет прав")) {
		return "You are not allowed to edit this post."
	}
	if (status === 404 || lower.includes("post not found") || lower.includes("не найден")) {
		return "Post not found."
	}
	if (lower.includes("at least 50") || lower.includes("string_too_short")) {
		return "Content must be at least 50 characters."
	}
	if (!detail || containsCyrillic(detail)) {
		return SAVE_DRAFT_ERROR_FALLBACK
	}
	return detail
}