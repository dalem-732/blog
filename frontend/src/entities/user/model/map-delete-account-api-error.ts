import { getAxiosErrorDetail } from "@/shared/api/axios-error"

export const DELETE_ACCOUNT_ERROR_FALLBACK = "Failed to delete account. Please try again."

const containsCyrillic = (text: string) => /[а-яА-ЯёЁ]/.test(text)

export const mapDeleteAccountApiError = (error: unknown): string => {
	const detail = getAxiosErrorDetail(error, "").trim()
	if (!detail) {
		return DELETE_ACCOUNT_ERROR_FALLBACK
	}

	const lower = detail.toLowerCase()

	if (
		lower.includes("неверный текущий пароль")
		|| lower.includes("invalid password")
		|| (lower.includes("incorrect") && lower.includes("password"))
		|| (lower.includes("wrong") && lower.includes("password"))
	) {
		return "Current password is incorrect."
	}

	if (containsCyrillic(detail)) {
		return DELETE_ACCOUNT_ERROR_FALLBACK
	}

	return detail
}
