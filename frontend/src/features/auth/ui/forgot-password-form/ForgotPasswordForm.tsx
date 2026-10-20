import { MailIcon } from "@/assets/icons"
import { Button } from "@/shared/button"
import { Input } from "@/shared/input"
import { useForm } from "react-hook-form"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { RequestPasswordReset } from "../../model/actions"
import type { IPasswordResetRequest } from "../../model/types"
import { VALIDATE_EMAIL, EMAIL_MAX_TOTAL } from "../../model/validation"
import { useState } from "react"

interface ForgotPasswordFormProps {
	onBack?: () => void
	onResendConfirmation?: () => void
}

export const ForgotPasswordForm = ({ onBack, onResendConfirmation }: ForgotPasswordFormProps) => {
	const dispatch = useAppDispatch()
	const { error, isLoading } = useAppSelector((state) => state.auth)
	const [submitted, setSubmitted] = useState(false)

	const {
		handleSubmit,
		register,
		reset,
		formState: { isValid, isSubmitting },
	} = useForm<IPasswordResetRequest>({
		defaultValues: {
			email: "",
		},
	})

	const onSubmit = async (data: IPasswordResetRequest) => {
		const result = await dispatch(RequestPasswordReset(data))
		if (RequestPasswordReset.fulfilled.match(result)) {
			setSubmitted(true)
			reset()
		}
	}

	if (submitted) {
		return (
			<div className="flex flex-col items-center text-center">
				<h2 className="text-lg font-semibold mb-4">Password Reset Link Sent</h2>
				<p className="text-text-secondary mb-6">
					If an account with this email exists, you will receive a password reset link shortly.
				</p>
				{onBack && (
					<button
						type="button"
						className="text-text-secondary hover:underline cursor-pointer"
						onClick={onBack}
					>
						Back to Login
					</button>
				)}
			</div>
		)
	}

	return (
		<div className="flex flex-col items-center">
			<h2 className="text-xl font-semibold mb-4">Forgot Password</h2>
			<p className="text-text-secondary text-sm mb-4 text-center">
				Enter your email to receive a password reset link.
			</p>
			<form className="w-full flex flex-col" onSubmit={handleSubmit(onSubmit)}>
				<div className="mb-4 flex flex-col gap-2">
					<Input
						{...register("email", VALIDATE_EMAIL)}
						leftIcon={<MailIcon />}
						maxLength={EMAIL_MAX_TOTAL}
						placeholder="name@example.com"
						label="Email"
						type="email"
						autoComplete="username"
						styles="pl-9.5"
					/>
				</div>
				{error && <div className="mb-3 text-rose-700 text-sm text-center">{error}</div>}
				<div className="flex justify-center mb-4">
					<Button
						type="submit"
						styles="w-full py-3"
						disabled={!isValid || isSubmitting || isLoading}
					>
						{isLoading ? "Sending..." : "Send Reset Link"}
					</Button>
				</div>
			</form>
			{onBack && (
				<button
					type="button"
					className="text-text-secondary text-sm hover:underline cursor-pointer"
					onClick={onBack}
				>
					Back to Login
				</button>
			)}
			{onResendConfirmation && (
				<p className="text-text-secondary text-sm text-center mt-4">
					Haven&apos;t confirmed your email?{" "}
					<button
						type="button"
						className="text-text-secondary hover:underline cursor-pointer"
						onClick={onResendConfirmation}
					>
						Resend confirmation email
					</button>
				</p>
			)}
		</div>
	)
}