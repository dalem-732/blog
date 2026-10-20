import { MailIcon } from "@/assets/icons"
import { Button } from "@/shared/button"
import { Input } from "@/shared/input"
import { useForm } from "react-hook-form"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { ResendConfirmation } from "../../model/actions"
import { VALIDATE_EMAIL, EMAIL_MAX_TOTAL } from "../../model/validation"
import { useState, useEffect } from "react"
import { setPendingResendEmail } from "../../model/slice"

interface ResendConfirmationFormProps {
	onBack?: () => void
}

export const ResendConfirmationForm = ({ onBack }: ResendConfirmationFormProps) => {
	const dispatch = useAppDispatch()
	const { error, isLoading, pendingResendEmail } = useAppSelector((state) => state.auth)
	const [submitted, setSubmitted] = useState(false)

	const {
		handleSubmit,
		register,
		reset,
		setValue,
		formState: { isValid, isSubmitting },
	} = useForm<{ email: string }>({
		defaultValues: {
			email: pendingResendEmail || "",
		},
	})

	useEffect(() => {
		if (pendingResendEmail) {
			setValue("email", pendingResendEmail)
		}
	}, [pendingResendEmail, setValue])

	const onSubmit = async (data: { email: string }) => {
		const result = await dispatch(ResendConfirmation(data.email))
		if (ResendConfirmation.fulfilled.match(result)) {
			setSubmitted(true)
			reset()
		}
	}

	if (submitted) {
		return (
			<div className="flex flex-col items-center text-center">
				<h2 className="text-lg font-semibold mb-4">Confirmation Email Sent</h2>
				<p className="text-text-secondary mb-6">Check your inbox for the verification link.</p>
				{onBack && (
					<button
						type="button"
						className="text-text-secondary hover:underline cursor-pointer"
						onClick={() => {
							dispatch(setPendingResendEmail(null))
							onBack()
						}}
					>
						Back to Login
					</button>
				)}
			</div>
		)
	}

	return (
		<div className="flex flex-col items-center">
			<h2 className="text-xl font-semibold mb-4">Resend Confirmation</h2>
			<p className="text-text-secondary text-sm mb-4 text-center">
				Enter your email to receive a new confirmation link.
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
						{isLoading ? "Sending..." : "Send Confirmation"}
					</Button>
				</div>
			</form>
			{onBack && (
				<button
					type="button"
					className="text-text-secondary text-sm hover:underline cursor-pointer"
					onClick={() => {
						dispatch(setPendingResendEmail(null))
						onBack()
					}}
				>
					Back to Login
				</button>
			)}
		</div>
	)
}
