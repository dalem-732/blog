export const PASSWORD_RESET_TOKEN_INVALID_MESSAGE = "Invalid or expired password reset token"

/** Локальная проверка JWT сброса (как AuthService.verify_token на бэке), без запроса API. */
export function getPasswordResetTokenValidationError(token: string): string | null {
	const parts = token.split(".")
	if (parts.length !== 3) {
		return PASSWORD_RESET_TOKEN_INVALID_MESSAGE
	}

	try {
		const base64 = parts[1].replaceAll("-", "+").replaceAll("_", "/")
		const payload = JSON.parse(atob(base64)) as { type?: string; exp?: number }

		if (payload.type !== "reset") {
			return PASSWORD_RESET_TOKEN_INVALID_MESSAGE
		}

		if (typeof payload.exp === "number" && payload.exp * 1000 <= Date.now()) {
			return PASSWORD_RESET_TOKEN_INVALID_MESSAGE
		}

		return null
	} catch {
		return PASSWORD_RESET_TOKEN_INVALID_MESSAGE
	}
}
