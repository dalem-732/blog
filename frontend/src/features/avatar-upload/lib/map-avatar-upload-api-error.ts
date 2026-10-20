import { getAxiosErrorDetail } from "@/shared/api/axios-error"
import { FORMAT_ERROR_MESSAGE, SIZE_ERROR_MESSAGE } from "./avatar-validation"

export const AVATAR_UPLOAD_ERROR_FALLBACK = "Unable to upload avatar. Please try again."

const containsCyrillic = (text: string) => /[а-яА-ЯёЁ]/.test(text)

export const mapAvatarUploadApiError = (error: unknown): string => {
	const detail = getAxiosErrorDetail(error, AVATAR_UPLOAD_ERROR_FALLBACK).trim()

	if (!detail) {
		return AVATAR_UPLOAD_ERROR_FALLBACK
	}

	if (/слишком большой|300\s*кб/i.test(detail)) {
		return SIZE_ERROR_MESSAGE
	}

	if (/неверный формат|jpg.*png.*webp/i.test(detail)) {
		return FORMAT_ERROR_MESSAGE
	}

	if (/не удалось (загрузить|сохранить) аватар/i.test(detail)) {
		return AVATAR_UPLOAD_ERROR_FALLBACK
	}

	if (containsCyrillic(detail)) {
		return AVATAR_UPLOAD_ERROR_FALLBACK
	}

	return detail
}
