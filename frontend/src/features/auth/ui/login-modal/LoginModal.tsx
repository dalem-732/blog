// src/features/auth/ui/login-modal/LoginModal.tsx
import { LogoIcon } from "@/assets/icons"
import { LoginForm } from "../login-form/LoginForm"
import { AuthTabs } from "../auth-tabs/AuthTabs"
import { useState, useEffect } from "react"
import { RegistrationForm } from "../registration-form/RegistrationForm"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import {
	setError,
	setSuccess,
	setIsOpenModal,
	setPendingRedirectPath,
	setPendingResendEmail,
} from "../../model/slice"
import { ForgotPasswordForm } from "../forgot-password-form/ForgotPasswordForm"
import { ResendConfirmationForm } from "../resend-confirmation-form/ResendConfirmationForm"
import { BASE_URL } from "@/shared/api/config"
import { SocialAuthSection } from "@/features/auth/ui/social-buttons/SocialAuthSection"
import { setPendingOAuthRedirect } from "../../model/oauthRedirect"
import { useLocation } from "react-router"

interface LoginModalProps {
	close?: () => void
}

const LoginModal = ({ close }: LoginModalProps) => {
	const [isActive, setIsActive] = useState<"in" | "up">("in")
	const [mode, setMode] = useState<"auth" | "forgot" | "resend">("auth")
	const [isSocialLoading, setIsSocialLoading] = useState(false)
	const [loginEmail, setLoginEmail] = useState("")
	const dispatch = useAppDispatch()
	const location = useLocation()
	const { pendingRedirectPath } = useAppSelector((state) => state.auth)

	useEffect(() => {
		dispatch(setError(null))
		dispatch(setSuccess(null))
	}, [dispatch])

	useEffect(() => {
		const resetSocialLoading = () => setIsSocialLoading(false)
		const onVisibilityChange = () => {
			if (document.visibilityState === "visible") {
				resetSocialLoading()
			}
		}
		window.addEventListener("pageshow", resetSocialLoading)
		document.addEventListener("visibilitychange", onVisibilityChange)
		return () => {
			window.removeEventListener("pageshow", resetSocialLoading)
			document.removeEventListener("visibilitychange", onVisibilityChange)
		}
	}, [])

	const btnActive = () => {
		dispatch(setError(null))
		dispatch(setSuccess(null))
		setIsSocialLoading(false)
		setMode("auth")
		setIsActive((prev) => (prev === "in" ? "up" : "in"))
	}

	const showForgotPassword = () => {
		dispatch(setError(null))
		setIsSocialLoading(false)
		setMode("forgot")
	}

	const showResendConfirmation = () => {
		dispatch(setError(null))
		setIsSocialLoading(false)
		setMode("resend")
	}

	const showResendConfirmationFromLogin = (email: string) => {
		dispatch(setError(null))
		dispatch(setPendingResendEmail(email))
		setIsSocialLoading(false)
		setMode("resend")
	}

	const backToAuth = () => {
		dispatch(setError(null))
		dispatch(setPendingResendEmail(null))
		setIsSocialLoading(false)
		setMode("auth")
	}

	const handleSocialLogin = (provider: "yandex" | "vk") => {
		if (isSocialLoading) return
		setIsSocialLoading(true)

		const redirectPath = pendingRedirectPath ?? `${location.pathname}${location.search}`
		setPendingOAuthRedirect(redirectPath)
		dispatch(setPendingRedirectPath(null))

		window.location.href = `${BASE_URL}/auth/oauth/${provider}/start`
	}

	const handleClose = () => {
		dispatch(setPendingRedirectPath(null))
		dispatch(setPendingResendEmail(null))
		setIsSocialLoading(false)
		setLoginEmail("")
		if (close) {
			close()
		} else {
			dispatch(setIsOpenModal(false))
		}
	}

	const renderAuthForm = () => {
		if (mode === "forgot") {
			return (
				<ForgotPasswordForm
					onBack={backToAuth}
					onResendConfirmation={showResendConfirmation}
				/>
			)
		}
		if (mode === "resend") {
			return <ResendConfirmationForm onBack={backToAuth} />
		}
		if (isActive === "in") {
			return (
				<>
					<LoginForm
						initialEmail={loginEmail}
						onEmailChange={setLoginEmail}
						onForgotPassword={showForgotPassword}
						onResendConfirmation={showResendConfirmationFromLogin}
					/>
					<div className="mt-4">
						<SocialAuthSection
							showAgreements
							onYandexClick={() => handleSocialLogin("yandex")}
							onVKClick={() => handleSocialLogin("vk")}
							isLoading={isSocialLoading}
						/>
					</div>
				</>
			)
		}
		return (
			<RegistrationForm
				initialEmail={loginEmail}
				onResend={showResendConfirmation}
				onYandexClick={() => handleSocialLogin("yandex")}
				onVKClick={() => handleSocialLogin("vk")}
				isSocialLoading={isSocialLoading}
			/>
		)
	}

	return (
		<div
			data-testid="auth-modal-overlay"
			className="fixed inset-0 z-50 overflow-y-auto"
		>
			<button
				type="button"
				data-testid="auth-modal-backdrop"
				aria-label="Close dialog"
				className="fixed inset-0 border-0 bg-[#A9A9A9CC] p-0 cursor-default"
				onClick={handleClose}
			/>
			<div className="relative z-10 flex min-h-full items-center justify-center p-4 pointer-events-none">
				<div
					data-testid="auth-modal"
					className="pointer-events-auto relative w-85.75 md:w-120 bg-white p-5 md:p-8.5 rounded-[20px]"
				>
					<button
						type="button"
						data-testid="auth-modal-close"
						aria-label="Close dialog"
						onClick={handleClose}
						className="absolute top-1 right-4 border-0 
          bg-transparent p-0 text-4xl cursor-pointer"
					>
						×
					</button>
					<div className="flex flex-col items-center">
						<div className="mb-12">
							<LogoIcon />
						</div>
						{mode === "auth" && (
							<div className="hidden md:flex">
								<AuthTabs
									btnActive={btnActive}
									isActiveIn={isActive === "in"}
									isActiveUp={isActive === "up"}
								/>
							</div>
						)}
					</div>
					{renderAuthForm()}
					{mode === "auth" && (
						<div className="md:hidden">
							<AuthTabs
								testIdSuffix="mobile"
								btnActive={btnActive}
								isActiveIn={isActive === "in"}
								isActiveUp={isActive === "up"}
							/>
						</div>
					)}
					{mode === "auth"
						&& (isActive === "in"
							? (
								<p className="md:hidden text-[14px] text-text-primary mt-3">
									Don&apos;t have an account?{" "}
									<button
										type="button"
										data-testid="auth-mobile-signup"
										onClick={() => btnActive()}
										className="inline border-0 bg-transparent p-0 font-inherit
                    text-blue-600 cursor-pointer no-underline"
									>
										Sign up
									</button>
								</p>
							)
							: (
								<p className="md:hidden text-[14px] text-text-primary mt-3">
									Already have an account?{" "}
									<button
										type="button"
										data-testid="auth-mobile-signin"
										onClick={() => btnActive()}
										className="inline border-0 bg-transparent p-0 font-inherit
                    text-blue-600 cursor-pointer no-underline"
									>
										Sign in
									</button>
								</p>
							))}
				</div>
			</div>
		</div>
	)
}

export default LoginModal