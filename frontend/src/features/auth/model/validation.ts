import type { RegisterOptions } from "react-hook-form"
import { z } from "zod"
import type { ILogin, IRegister } from "./types"

type EmailFieldForm = { email: string }

export type PasswordFieldForm = { password: string; confirm_password: string }

export const EMAIL_MAX_TOTAL = 254
export const EMAIL_MAX_LOCAL = 64
export const EMAIL_MAX_DOMAIN = 159
export const PASSWORD_MAX_LENGTH = 100
export const PASSWORD_MIN_LENGTH = 12

export const EMAIL_INVALID_FORMAT = "Invalid email format"

const ALLOWED_SPECIAL_CHARACTERS = [
	"!", "@", "$", "%", "^", "*", "(", ")", ",", ".", "?", ":", "{", "}", "|",
] as const
const FORBIDDEN_SPECIAL_CHARACTERS = ["'", '"', "\\", ";", "/", "<", ">", "#", "&"] as const

const escapeForCharClass = (char: string) => `\\${char}`

export const PASSWORD_SPECIAL_CHARS_LIST = ALLOWED_SPECIAL_CHARACTERS.join("")
const PASSWORD_SPECIAL_CHARS = new RegExp(`[${ALLOWED_SPECIAL_CHARACTERS.join("")}]`)
const PASSWORD_FORBIDDEN_CHARS = new RegExp(
	`[${FORBIDDEN_SPECIAL_CHARACTERS.map(escapeForCharClass).join("")}]`
)
export const PASSWORD_SPECIAL_CHARS_HINT
	= "Password must contain at least one special character "
	+ `(${PASSWORD_SPECIAL_CHARS_LIST})`
export const PASSWORD_FIELD_HELPER_TEXT
	= `Include at least one special character: ${PASSWORD_SPECIAL_CHARS_LIST}`

const EMAIL_ALLOWED_CHARS = /^[a-zA-Z0-9@._-]+$/
const emailSchema = z.email().max(EMAIL_MAX_TOTAL)

export const trimEmail = (email: string) => email.trim()

export const validateEmailTz = (value: string): true | string => {
	const trimmed = trimEmail(value)
	if (!trimmed) return "Field cannot be empty."
	if (trimmed.length > EMAIL_MAX_TOTAL) return "Email must not exceed 254 characters"
	if (/\s/.test(trimmed)) return EMAIL_INVALID_FORMAT
	if (trimmed.includes("--") || trimmed.includes("..")) return EMAIL_INVALID_FORMAT
	if (trimmed.startsWith(".") || trimmed.startsWith("-")) return EMAIL_INVALID_FORMAT
	if (!EMAIL_ALLOWED_CHARS.test(trimmed)) return EMAIL_INVALID_FORMAT

	const atIndex = trimmed.lastIndexOf("@")
	if (atIndex <= 0 || atIndex === trimmed.length - 1) return EMAIL_INVALID_FORMAT

	const localPart = trimmed.slice(0, atIndex)
	const domainPart = trimmed.slice(atIndex + 1)
	if (localPart.length > EMAIL_MAX_LOCAL) {
		return "Email local part must not exceed 64 characters"
	}
	if (domainPart.length > EMAIL_MAX_DOMAIN) {
		return "Email domain must not exceed 159 characters"
	}
	if (!emailSchema.safeParse(trimmed).success) return EMAIL_INVALID_FORMAT

	return true
}

const PASSWORD_LENGTH_RULES = {
	required: "Field cannot be empty.",
	minLength: { value: PASSWORD_MIN_LENGTH, message: "Password must contain at least 12 characters" },
	maxLength: { value: PASSWORD_MAX_LENGTH, message: "Password must contain no more than 100 characters" },
} as const

export const VALIDATE_PASSWORD: RegisterOptions<PasswordFieldForm, "password"> = {
	...PASSWORD_LENGTH_RULES,
	validate: {
		uppercase: (value) =>
			/[A-Z]/.test(value) || "Password must contain at least one uppercase letter",
		lowercase: (value) =>
			/[a-z]/.test(value) || "Password must contain at least one lowercase letter",
		digit: (value) => /\d/.test(value) || "Password must contain at least one digit",
		special: (value) =>
			PASSWORD_SPECIAL_CHARS.test(value) || PASSWORD_SPECIAL_CHARS_HINT,
		noForbiddenChars: (value) =>
			!PASSWORD_FORBIDDEN_CHARS.test(value) || "Password contains invalid characters",
		noEmailInside: (value, formValues) => {
			const email = trimEmail((formValues as { email?: string }).email ?? "")
			const localPart = email?.split("@")[0]?.toLowerCase()
			if (localPart && value.toLowerCase().includes(localPart)) {
				return "Password cannot contain your email"
			}
			return true
		},
	},
}

export const VALIDATE_CONFIRM_PASSWORD: RegisterOptions<PasswordFieldForm, "confirm_password"> = {
	...PASSWORD_LENGTH_RULES,
	validate: (val, formValues) => {
		return formValues.password === val || "Passwords do not match"
	},
}

export const VALIDATE_EMAIL: RegisterOptions<EmailFieldForm, "email"> = {
	required: "Field cannot be empty.",
	maxLength: { value: EMAIL_MAX_TOTAL, message: "Email must not exceed 254 characters" },
	validate: {
		format: (value) => validateEmailTz(value),
	},
}

export const VALIDATE_USERNAME: RegisterOptions<IRegister, "username"> = {
	required: "Field cannot be empty.",
	minLength: { value: 3, message: "Username must contain between 3 and 30 characters" },
	maxLength: { value: 30, message: "Username must contain between 3 and 30 characters" },
	pattern: {
		value: /^[a-zA-Z0-9_.]+$/,
		message: "Username contains invalid characters",
	},
	validate: (value) => {
		if (/^[._]/.test(value) || /[._]$/.test(value)) {
			return "Username cannot start or end with a dot or underscore"
		}
		if (/\.{2,}/.test(value)) return "Username cannot contain consecutive dots"
		if (/_{2,}/.test(value)) return "Username cannot contain consecutive underscores"
		return true
	},
}

export const VALIDATE_LOGIN_EMAIL: RegisterOptions<ILogin, "email"> = {
	required: "Field cannot be empty.",
	maxLength: { value: EMAIL_MAX_TOTAL, message: "Email must not exceed 254 characters" },
	validate: {
		format: (value) => validateEmailTz(value),
	},
}

export const VALIDATE_LOGIN_PASSWORD: RegisterOptions<ILogin, "password"> = {
	...PASSWORD_LENGTH_RULES,
}

export const VALIDATE_AGREEMENT = {
	required: "You must accept the privacy policy",
} as const

export const VALIDATE_AGREEMENT_REQUIRED = {
	required: "You must accept terms of service",
} as const