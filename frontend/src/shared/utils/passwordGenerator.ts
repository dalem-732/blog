const ALLOWED_SPECIAL = "!@$%^*(),.?:{}|"
const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
const LOWER = "abcdefghijklmnopqrstuvwxyz"
const DIGITS = "0123456789"
const PASSWORD_LENGTH = 16
const MAX_ATTEMPTS = 100

const ALL_ALLOWED = UPPER + LOWER + DIGITS + ALLOWED_SPECIAL
const FORBIDDEN_CHARS = /['"\\;<>#&/]/
const REQUIRED_SPECIAL = /[!@$%^*(),.?:{}|]/

const getRandomInt = (max: number): number => {
	const buffer = new Uint32Array(1)
	crypto.getRandomValues(buffer)
	return buffer[0] % max
}

const getRandomChar = (chars: string): string => chars[getRandomInt(chars.length)]

const shuffleArray = <T>(arr: T[]): T[] => {
	const result = [...arr]
	for (let i = result.length - 1; i > 0; i--) {
		const j = getRandomInt(i + 1);
		[result[i], result[j]] = [result[j], result[i]]
	}
	return result
}

const getEmailLocalPart = (email?: string): string => {
	if (!email) return ""
	return email.trim().split("@")[0]?.toLowerCase() || ""
}

export const meetsGeneratedPasswordRules = (password: string, email?: string): boolean => {
	if (password.length < 12 || password.length > 100) return false
	if (!/[A-Z]/.test(password)) return false
	if (!/[a-z]/.test(password)) return false
	if (!/\d/.test(password)) return false
	if (!REQUIRED_SPECIAL.test(password)) return false
	if (FORBIDDEN_CHARS.test(password)) return false

	const localPart = getEmailLocalPart(email)
	if (localPart && password.toLowerCase().includes(localPart)) return false

	return true
}

const buildCandidatePassword = (): string => {
	const chars = [
		getRandomChar(UPPER),
		getRandomChar(LOWER),
		getRandomChar(DIGITS),
		getRandomChar(ALLOWED_SPECIAL),
	]

	for (let i = chars.length; i < PASSWORD_LENGTH; i++) {
		chars.push(getRandomChar(ALL_ALLOWED))
	}

	return shuffleArray(chars).join("")
}

/**
 * Генерирует пароль длиной 16 символов, удовлетворяющий правилам валидации.
 * @param email – если передан, пароль не будет содержать локальную часть email (без учёта регистра)
 */
export const generateSecurePassword = (email?: string): string => {
	for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
		const password = buildCandidatePassword()
		if (meetsGeneratedPasswordRules(password, email)) {
			return password
		}
	}

	throw new Error("Failed to generate a valid password")
}
