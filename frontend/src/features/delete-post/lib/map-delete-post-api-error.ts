import { getAxiosErrorDetail, getAxiosErrorStatus } from "@/shared/api/axios-error"

export const DELETE_POST_ERROR_FALLBACK = "Failed to delete post. Please try again."

const containsCyrillic = (text: string) => /[а-яА-ЯёЁ]/.test(text)

export const mapDeletePostApiError = (error: unknown): string => {
	const status = getAxiosErrorStatus(error)
	const detail = getAxiosErrorDetail(error, "").trim()
	const lower = detail.toLowerCase()

	if (
		status === 403
		|| lower.includes("not enough permissions")
		|| lower.includes("недостаточно прав")
		|| lower.includes("нет прав")
	) {
		return "You are not allowed to delete this post."
	}

	if (
		status === 404
		|| lower.includes("post not found")
		|| lower.includes("пост не найден")
	) {
		return "Post not found."
	}

	if (!detail) {
		return DELETE_POST_ERROR_FALLBACK
	}

	if (containsCyrillic(detail)) {
		return DELETE_POST_ERROR_FALLBACK
	}

	return detail
}
