import { useEffect, useState } from "react"
import { useSearchParams, useNavigate } from "react-router"
import { PasswordResetConfirmForm } from "@/features/auth/ui/password-reset-confirm-form/PasswordResetConfirmForm"
import { useAppDispatch } from "@/hooks/redux"
import { getPasswordResetTokenValidationError } from "@/features/auth/model/passwordResetToken"
import { setError, setIsOpenModal } from "@/features/auth/model/slice"

const MISSING_TOKEN_MESSAGE
	= "Invalid or missing password reset token. Please request a new password reset."

const PasswordResetConfirmPage = () => {
	const dispatch = useAppDispatch()
	const [searchParams] = useSearchParams()
	const navigate = useNavigate()
	const [tokenRejection, setTokenRejection] = useState<{ token: string; message: string } | null>(null)

	const token = searchParams.get("token")
	const missingToken = !token
	const clientTokenError = token ? getPasswordResetTokenValidationError(token) : null
	const isRejectedByApi = Boolean(token && tokenRejection?.token === token)
	const showForm = Boolean(token && !clientTokenError && !isRejectedByApi)
	const invalidLinkMessage = missingToken
		? MISSING_TOKEN_MESSAGE
		: (tokenRejection?.message ?? clientTokenError ?? MISSING_TOKEN_MESSAGE)

	useEffect(() => {
		dispatch(setError(null))
	}, [dispatch, token])

	const goToLogin = () => {
		dispatch(setError(null))
		dispatch(setIsOpenModal(true))
		navigate("/")
	}

	const handleSuccess = () => {
		// Redirect to login page after 2 seconds
		setTimeout(() => {
			goToLogin()
		}, 2000)
	}

	const handleError = (message: string) => {
		if (token) {
			setTokenRejection({ token, message })
		}
	}

	return (
		<div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 to-gray-100 p-4">
			<div className="w-full max-w-md bg-white rounded-2xl shadow-lg p-8">
				<div className="mb-8 text-center">
					<h1 className="text-3xl font-bold text-text-primary">Password Reset</h1>
				</div>

				{showForm && token
					? (
						<PasswordResetConfirmForm token={token} onSuccess={handleSuccess} onError={handleError} />
					)
					: (
						<div className="flex flex-col items-center text-center">
							<div className="mb-4 text-red-600 text-6xl">⚠</div>
							<h2 className="text-xl font-semibold mb-4 text-red-600">Invalid Reset Link</h2>
							<p className="text-text-secondary mb-6">{invalidLinkMessage}</p>
							<button
								type="button"
								onClick={goToLogin}
								className="text-blue-600 hover:underline cursor-pointer"
							>
								Back to Login
							</button>
						</div>
					)}
			</div>
		</div>
	)
}

export default PasswordResetConfirmPage
