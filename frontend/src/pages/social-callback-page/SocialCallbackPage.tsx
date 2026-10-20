// src/pages/social-callback-page/SocialCallbackPage.tsx
import { useEffect, useState } from "react"
import { useSearchParams, useNavigate } from "react-router"
import { useAppDispatch } from "@/hooks/redux"
import { completeSocialLogin } from "@/features/auth/model/actions"
import { getPendingOAuthRedirect, clearPendingOAuthRedirect } from "@/features/auth/model/oauthRedirect"

const SocialCallbackPage = () => {
	const [searchParams] = useSearchParams()
	const navigate = useNavigate()
	const dispatch = useAppDispatch()
	const [error, setError] = useState<string | null>(null)

	useEffect(() => {
		const status = searchParams.get("status")

		if (status === "success") {
			dispatch(completeSocialLogin())
				.unwrap()
				.then(() => {
					const redirectTo = getPendingOAuthRedirect() ?? "/"
					clearPendingOAuthRedirect()
					navigate(redirectTo, { replace: true })
				})
				.catch((err) => {
					setError(typeof err === "string" ? err : "Something went wrong during social login.")
				})
		} else if (status === "error") {
			// eslint-disable-next-line react-hooks/set-state-in-effect
			setError("We couldn't complete sign-in. Try another method.")
		} else {
			setError("Invalid callback parameters.")
		}
	}, [searchParams, dispatch, navigate])

	if (error) {
		return (
			<div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
				<div className="bg-white p-8 rounded-lg shadow-md max-w-md text-center">
					<h2 className="text-xl font-semibold text-red-600 mb-2">Authentication Failed</h2>
					<p className="text-text-secondary mb-4">{error}</p>
					<button
						onClick={() => navigate("/")}
						className="text-brand hover:underline cursor-pointer"
					>
						Go to Home
					</button>
				</div>
			</div>
		)
	}

	return (
		<div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
			<div className="text-text-secondary">Completing sign-in...</div>
		</div>
	)
}

export default SocialCallbackPage