import { PASSWORD_SPECIAL_CHARS_HINT } from "@/features/auth/model/validation"
import { getAxiosErrorDetail } from "@/shared/api/axios-error"

export const PASSWORD_CHANGE_ERROR_FALLBACK = "Failed to update password. Please try again."

const containsCyrillic = (text: string) => /[а-яА-ЯёЁ]/.test(text)

export const mapPasswordChangeApiError = (error: unknown): string => {
	const detail = getAxiosErrorDetail(error, "").trim()
	if (!detail) {
		return PASSWORD_CHANGE_ERROR_FALLBACK
	}

	const lower = detail.toLowerCase()

	if (lower.includes("неверный текущий пароль")
		|| lower.includes("invalid password")
		|| (lower.includes("incorrect") && lower.includes("password"))
		|| (lower.includes("wrong") && lower.includes("password"))) {
		return "Current password is incorrect."
	}
	if (lower.includes("не совпадают")
		|| lower.includes("пароли не совпадают")
		|| (lower.includes("password") && lower.includes("match"))) {
		return "Passwords do not match."
	}
	if (lower.includes("должен отличаться")
		|| lower.includes("same as")
		|| (lower.includes("different") && lower.includes("current"))) {
		return "New password must be different from your current password."
	}
	if (lower.includes("password") && lower.includes("special")) {
		return PASSWORD_SPECIAL_CHARS_HINT
	}
	if (containsCyrillic(detail)) {
		return PASSWORD_CHANGE_ERROR_FALLBACK
	}

	return detail
}
