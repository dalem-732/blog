import { createAsyncThunk } from "@reduxjs/toolkit"
import type { ILogin, IRegister, IPasswordResetRequest, IPasswordResetConfirm } from "./types"
import axios from "axios"
import { logout, setBootstrapped, setSessionActive, setError, setLoading } from "./slice"
import { PASSWORD_SPECIAL_CHARS_HINT, trimEmail } from "./validation"
import { resetUser } from "@/entities/user/model/slice"
import { BASE_URL as API_URL } from "@/shared/api/config"
import { fetchUser } from "@/entities/user/model/actions"
import { clearPendingOAuthRedirect } from "./oauthRedirect"

// === Вспомогательные функции нормализации ошибок ===

const normalizeErrorDetail = (value: unknown): string => {
	if (typeof value === "string") return value
	if (typeof value === "number" || typeof value === "boolean") return String(value)
	if (Array.isArray(value)) return value.map(normalizeErrorDetail).filter(Boolean).join(" ")
	if (value && typeof value === "object") {
		const record = value as Record<string, unknown>
		if (typeof record.msg === "string") return record.msg
		if (typeof record.detail === "string") return record.detail
		return Object.values(record).map(normalizeErrorDetail).filter(Boolean).join(" ")
	}
	return ""
}

const REGISTRATION_CONFLICT_MESSAGE
	= "We couldn't complete registration. Check your details, or sign in if you already have an account."

const REGISTRATION_FALLBACK_MESSAGE
	= "The service is temporarily unavailable. Try again later."

const LOGIN_RATE_LIMIT_MESSAGE = "Too many login attempts. Try again in an hour."

export const LOGIN_EMAIL_NOT_CONFIRMED_MESSAGE = "Your account is not confirmed yet"

const isRegistrationConflictDetail = (text: string) => {
	const lower = text.toLowerCase()
	if (
		/пользователь с таким (email|username)/i.test(text)
		|| (/уже существует/.test(text) && /(email|username)/i.test(text))
	) {
		return true
	}
	if (
		lower.includes("email")
		&& (lower.includes("already")
			|| lower.includes("taken")
			|| lower.includes("registered")
			|| lower.includes("exists"))
	) {
		return true
	}
	if (
		lower.includes("username")
		&& (lower.includes("already")
			|| lower.includes("taken")
			|| lower.includes("registered")
			|| lower.includes("exists"))
	) {
		return true
	}
	return false
}

export const getErrorMessage = (error: unknown, fallback: string) => {
	if (!axios.isAxiosError(error)) return fallback

	const detail = error.response?.data?.detail
	const raw = normalizeErrorDetail(detail).trim()
	if (!raw) return fallback

	const text = raw.replace(/^[[\]{}"']+|[[\]{}"']+$/g, "").replace(/\s+/g, " ").trim()
	if (isRegistrationConflictDetail(text)) return REGISTRATION_CONFLICT_MESSAGE

	if (/[а-яА-ЯёЁ]/.test(text)) return fallback

	const lowerText = text.toLowerCase()

	if (
		lowerText.includes("invalid login")
		|| lowerText.includes("invalid credentials")
		|| lowerText.includes("wrong password")
		|| lowerText.includes("incorrect password")
		|| lowerText.includes("no active account")
	) {
		return "Invalid login or password."
	}

	if (lowerText.includes("password") && lowerText.includes("special")) {
		return PASSWORD_SPECIAL_CHARS_HINT
	}

	if (lowerText.includes("password") && lowerText.includes("match")) {
		return "Passwords do not match."
	}

	if (lowerText.includes("invalid email") || lowerText.includes("email format")) {
		return "Invalid email format."
	}

	if (lowerText.includes("password") && lowerText.includes("email")) {
		return "Password cannot contain your email"
	}

	if (lowerText.includes("field cannot be empty") || lowerText.includes("required")) {
		return fallback
	}

	return text
}

const getLoginErrorMessage = (error: unknown) => {
	if (axios.isAxiosError(error) && error.response?.status === 429) {
		return LOGIN_RATE_LIMIT_MESSAGE
	}
	if (axios.isAxiosError(error)) {
		const detail = normalizeErrorDetail(error.response?.data?.detail).trim()
		if (detail === "email_not_confirmed") {
			return LOGIN_EMAIL_NOT_CONFIRMED_MESSAGE
		}
	}
	return getErrorMessage(error, "Invalid login or password.")
}

const getApiErrorMessage = (error: unknown) =>
	getErrorMessage(error, "Something went wrong. Please try again.")

const getResendConfirmationErrorMessage = (error: unknown): string => {
	if (!axios.isAxiosError(error)) {
		return "Something went wrong. Please try again."
	}
	const detail = error.response?.data?.detail
	const raw = normalizeErrorDetail(detail).trim()
	if (!raw) {
		return "Something went wrong. Please try again."
	}

	if (/уже подтвержд[её]н/i.test(raw) || /already confirmed/i.test(raw)) {
		return "This email is already confirmed. You can sign in."
	}

	if (/[а-яА-ЯёЁ]/.test(raw)) {
		return "Something went wrong. Please try again."
	}

	return raw
}

const getConfirmEmailErrorMessage = (error: unknown): string => {
	if (!axios.isAxiosError(error)) {
		return "Something went wrong. Please try again."
	}
	const detail = error.response?.data?.detail
	const raw = normalizeErrorDetail(detail).trim()
	if (!raw) {
		return "This confirmation link is invalid or has expired."
	}

	if (/уже подтвержд[её]н/i.test(raw) || /already confirmed/i.test(raw)) {
		return "This email is already confirmed. You can sign in."
	}

	return "This confirmation link is invalid or has expired."
}

// === Thunk'и аутентификации ===

export const Register = createAsyncThunk(
	"auth/register",
	async (registerData: IRegister, { dispatch, rejectWithValue }) => {
		try {
			dispatch(setLoading(true))
			const response = await axios.post(
				`${API_URL}/auth/register`,
				{ ...registerData, email: trimEmail(registerData.email) },
				{
					withCredentials: true,
					skipGlobalServerError: true,
				}
			)
			dispatch(setLoading(false))
			return response.data
		} catch (error) {
			const message = getErrorMessage(error, REGISTRATION_FALLBACK_MESSAGE)
			dispatch(setLoading(false))
			dispatch(setError(message))
			return rejectWithValue(message)
		}
	}
)

export const Login = createAsyncThunk(
	"auth/login",
	async (loginData: ILogin, { dispatch, rejectWithValue }) => {
		try {
			const params = new URLSearchParams()
			params.append("username", trimEmail(loginData.email))
			params.append("password", loginData.password)
			await axios.post(
				`${API_URL}/auth/login`,
				params,
				{
					headers: {
						"Content-Type": "application/x-www-form-urlencoded",
					},
					withCredentials: true,
					skipGlobalServerError: true,
				}
			)
		} catch (error) {
			const message = getLoginErrorMessage(error)
			dispatch(setError(message))
			return rejectWithValue(message)
		}

		// Cookie-модель: сессия считается живой только после успешного
		// GET /users/me по HttpOnly cookie — как в completeSocialLogin и
		// bootstrapSession. Если cookie не встала (401), не ставим isAuth
		// по факту успешного POST /auth/login, иначе будет короткий flash
		// «залогинен» с последующим logout.
		try {
			await dispatch(fetchUser()).unwrap()
		} catch {
			const message = "Signed in, but the session could not be confirmed. Please try again."
			dispatch(setError(message))
			return rejectWithValue(message)
		}

		dispatch(setSessionActive())
		return true
	}
)

export const Logout = createAsyncThunk(
	"auth/logout",
	async (_, { dispatch, rejectWithValue }) => {
		const clearSession = () => {
			clearPendingOAuthRedirect()
			dispatch(logout())
			dispatch(resetUser())
		}

		try {
			dispatch(setLoading(true))
			const response = await axios.post(
				`${API_URL}/auth/logout`,
				{},
				{ withCredentials: true }
			)
			clearSession()
			dispatch(setLoading(false))
			return response.data
		} catch (error) {
			clearSession()
			dispatch(setLoading(false))
			return rejectWithValue(getErrorMessage(error, "Logout failed. Please try again."))
		}
	}
)

export const RequestPasswordReset = createAsyncThunk(
	"auth/password-reset",
	async (data: IPasswordResetRequest, { dispatch, rejectWithValue }) => {
		try {
			dispatch(setLoading(true))

			const response = await axios.post(
				`${API_URL}/auth/password-reset`,
				{ email: trimEmail(data.email) },
				{
					withCredentials: true,
					skipGlobalServerError: true,
				}
			)
			dispatch(setLoading(false))
			return response.data
		} catch (error) {
			const message = getApiErrorMessage(error)
			dispatch(setError(message))
			return rejectWithValue(message)
		}
	}
)

export const ConfirmPasswordReset = createAsyncThunk(
	"auth/password-reset/confirm",
	async (data: IPasswordResetConfirm, { dispatch, rejectWithValue }) => {
		try {
			dispatch(setLoading(true))

			const response = await axios.post(
				`${API_URL}/auth/password-reset/confirm`,
				{
					token: data.token,
					new_password: data.password,
					confirm_password: data.confirm_password,
				},
				{
					withCredentials: true,
					skipGlobalServerError: true,
				}
			)
			dispatch(setLoading(false))
			return response.data
		} catch (error) {
			const message = getApiErrorMessage(error)
			dispatch(setError(message))
			return rejectWithValue(message)
		}
	}
)

export const ResendConfirmation = createAsyncThunk(
	"auth/resendConfirmation",
	async (email: string, { dispatch, rejectWithValue }) => {
		try {
			dispatch(setLoading(true))
			const response = await axios.post(
				`${API_URL}/auth/resend-confirmation`,
				{ email: trimEmail(email) },
				{
					withCredentials: true,
					skipGlobalServerError: true,
				}
			)
			dispatch(setLoading(false))
			return response.data
		} catch (error) {
			const message = getResendConfirmationErrorMessage(error)
			dispatch(setError(message))
			return rejectWithValue(message)
		}
	}
)

export const ConfirmEmail = createAsyncThunk(
	"auth/confirmEmail",
	async (token: string, { dispatch, rejectWithValue }) => {
		try {
			dispatch(setLoading(true))
			const response = await axios.get(`${API_URL}/auth/verify-email`, {
				params: { token },
				withCredentials: true,
				skipGlobalServerError: true,
			})
			dispatch(setLoading(false))
			return response.data
		} catch (error) {
			const message = getConfirmEmailErrorMessage(error)
			dispatch(setError(message))
			dispatch(setLoading(false))
			return rejectWithValue(message)
		}
	}
)

// ===================== Bootstrap (F5 / первичная загрузка) =====================


export const bootstrapSession = createAsyncThunk(
	"auth/bootstrapSession",
	async (_, { dispatch }) => {
		try {
			await dispatch(fetchUser()).unwrap()
			dispatch(setSessionActive())
		} catch {
			dispatch(setBootstrapped())
		}
	}
)

// ===================== Социальная авторизация =====================

export const startSocialLogin = createAsyncThunk(
	"auth/startSocialLogin",
	async (provider: "yandex" | "vk") => {
		window.location.href = `${API_URL}/auth/oauth/${provider}/start`
		return null
	}
)

export const completeSocialLogin = createAsyncThunk(
	"auth/completeSocialLogin",
	async (_, { dispatch, rejectWithValue }) => {
		try {
			await dispatch(fetchUser()).unwrap()
			dispatch(setSessionActive())
			return true
		} catch {
			const message = "Something went wrong during social login."
			dispatch(setError(message))
			return rejectWithValue(message)
		}
	}
)