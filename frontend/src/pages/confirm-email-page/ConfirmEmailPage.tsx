import { useEffect, useRef, useState } from "react"
import { useSearchParams, useNavigate } from "react-router"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { ConfirmEmail } from "@/features/auth/model/actions"
import { setIsOpenModal } from "@/features/auth/model/slice"

const MISSING_TOKEN_MESSAGE = "Invalid or missing confirmation link."
const REDIRECT_DELAY_MS = 2000

const ConfirmEmailPage = () => {
	const [searchParams] = useSearchParams()
	const navigate = useNavigate()
	const dispatch = useAppDispatch()
	const { isLoading } = useAppSelector((state) => state.auth)
	const [localError, setLocalError] = useState<string | null>(null)
	const [success, setSuccess] = useState(false)
	const verifyRequestKeyRef = useRef<string | null>(null)
	const token = searchParams.get("token")

	useEffect(() => {
		if (!token || verifyRequestKeyRef.current === token) {
			return
		}
		verifyRequestKeyRef.current = token

		dispatch(ConfirmEmail(token))
			.unwrap()
			.then(() => {
				setSuccess(true)
			})
			.catch((err) => {
				setLocalError(typeof err === "string" ? err : "Something went wrong.")
			})
	}, [token, dispatch])

	useEffect(() => {
		if (!success) {
			return
		}

		const timeoutId = window.setTimeout(() => {
			dispatch(setIsOpenModal(true))
			navigate("/")
		}, REDIRECT_DELAY_MS)

		return () => {
			window.clearTimeout(timeoutId)
		}
	}, [success, dispatch, navigate])

	const goToLogin = () => {
		dispatch(setIsOpenModal(true))
		navigate("/")
	}

	if (!token) {
		return (
			<div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
				<div className="w-full max-w-md bg-white rounded-2xl shadow-lg p-8 text-center">
					<div className="mb-4 text-red-600 text-6xl">⚠</div>
					<h1 className="text-2xl font-bold text-text-primary mb-4">Confirmation Failed</h1>
					<p className="text-text-secondary mb-6">{MISSING_TOKEN_MESSAGE}</p>
					<button
						type="button"
						onClick={goToLogin}
						className="text-brand hover:underline cursor-pointer"
					>
						Back to Login
					</button>
				</div>
			</div>
		)
	}

	if (success) {
		return (
			<div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
				<div className="w-full max-w-md bg-white rounded-2xl shadow-lg p-8 text-center">
					<div className="mb-4 text-green-600 text-6xl">✅</div>
					<h1 className="text-2xl font-bold text-text-primary mb-4">Email Confirmed</h1>
					<p className="text-text-secondary mb-6">Your email has been confirmed. You can sign in now.</p>
					<p className="text-sm text-text-secondary">Redirecting to login...</p>
				</div>
			</div>
		)
	}

	if (localError) {
		return (
			<div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
				<div className="w-full max-w-md bg-white rounded-2xl shadow-lg p-8 text-center">
					<div className="mb-4 text-red-600 text-6xl">⚠</div>
					<h1 className="text-2xl font-bold text-text-primary mb-4">Confirmation Failed</h1>
					<p className="text-text-secondary mb-6">{localError}</p>
					<button
						type="button"
						onClick={goToLogin}
						className="text-brand hover:underline cursor-pointer"
					>
						Back to Login
					</button>
				</div>
			</div>
		)
	}

	if (isLoading || (!success && !localError)) {
		return (
			<div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
				<div className="text-text-secondary">Confirming your email...</div>
			</div>
		)
	}

	return null
}

export default ConfirmEmailPage
