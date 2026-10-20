import { EyeIcon, EyeOffIcon, PasswordIcon } from "@/assets/icons"
import { Button } from "@/shared/button"
import { Input } from "@/shared/input"
import { PasswordInputWithGenerator } from "@/shared/password-input"
import { useState } from "react"
import { Controller, useForm } from "react-hook-form"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { ConfirmPasswordReset } from "../../model/actions"
import type { IPasswordResetConfirm } from "../../model/types"
import { PASSWORD_RESET_TOKEN_INVALID_MESSAGE } from "../../model/passwordResetToken"
import {
	VALIDATE_CONFIRM_PASSWORD,
	VALIDATE_PASSWORD,
	PASSWORD_FIELD_HELPER_TEXT,
	PASSWORD_MAX_LENGTH,
	type PasswordFieldForm,
} from "../../model/validation"

interface PasswordResetConfirmFormProps {
	token: string
	onSuccess?: () => void
	onError?: (message: string) => void
}

const isPasswordResetTokenError = (message: string) =>
	message.includes(PASSWORD_RESET_TOKEN_INVALID_MESSAGE) || /токен|token/i.test(message)

export const PasswordResetConfirmForm = ({ token, onSuccess, onError }: PasswordResetConfirmFormProps) => {
	const [showConfirmPassword, setShowConfirmPassword] = useState(false)
	const dispatch = useAppDispatch()
	const { error, isLoading } = useAppSelector((state) => state.auth)
	const [successMessage, setSuccessMessage] = useState<string | null>(null)

	const {
		handleSubmit,
		register,
		control,
		setValue,
		formState: { isValid, isSubmitting, errors },
	} = useForm<PasswordFieldForm>({
		mode: "onTouched",
		defaultValues: {
			password: "",
			confirm_password: "",
		},
	})

	const onSubmit = async (data: PasswordFieldForm) => {
		const resetData: IPasswordResetConfirm = {
			token,
			password: data.password,
			confirm_password: data.confirm_password,
		}
		const result = await dispatch(ConfirmPasswordReset(resetData))
		if (ConfirmPasswordReset.fulfilled.match(result)) {
			setSuccessMessage("Password reset successfully! You can now log in with your new password.")
			if (onSuccess) {
				setTimeout(onSuccess, 2000)
			}
		} else {
			const message = typeof result.payload === "string" ? result.payload : ""
			if (message && isPasswordResetTokenError(message)) {
				onError?.(message)
			}
		}
	}

	if (successMessage) {
		return (
			<div className="flex flex-col items-center text-center">
				<h2 className="text-lg font-semibold mb-4 text-green-600">Success!</h2>
				<p className="text-text-secondary mb-4">{successMessage}</p>
			</div>
		)
	}

	return (
		<div className="flex flex-col items-center">
			<h2 className="text-xl font-semibold mb-4">Set New Password</h2>
			<form className="w-full flex flex-col" onSubmit={handleSubmit(onSubmit)}>
				<div className="mb-4 flex flex-col gap-4">
					<Controller
						name="password"
						control={control}
						rules={VALIDATE_PASSWORD}
						render={({ field }) => (
							<div className="flex flex-col">
								<PasswordInputWithGenerator
									value={field.value || ""}
									onChange={field.onChange}
									onBlur={field.onBlur}
									onGenerate={(generatedPassword: string) => {
										setValue("confirm_password", generatedPassword, { shouldValidate: true })
									}}
									label="Password"
									placeholder="●●●●●●●●●●●"
									helperText={PASSWORD_FIELD_HELPER_TEXT}
									error={errors.password?.message}
									disabled={isSubmitting || isLoading}
								/>
								{errors.password && (
									<span className="text-rose-700 text-sm mt-1">
										{errors.password.message}
									</span>
								)}
							</div>
						)}
					/>

					<div className="flex flex-col">
						<Input
							{...register("confirm_password", VALIDATE_CONFIRM_PASSWORD)}
							leftIcon={<PasswordIcon />}
							maxLength={PASSWORD_MAX_LENGTH}
							onClickRightIcon={() => setShowConfirmPassword(!showConfirmPassword)}
							rightIcon={showConfirmPassword ? <EyeOffIcon /> : <EyeIcon />}
							placeholder="●●●●●●●●●●●"
							label="Confirm Password"
							type={showConfirmPassword ? "text" : "password"}
							autoComplete="new-password"
							styles="pl-9.5"
						/>
						{errors.confirm_password && (
							<span className="text-rose-700 text-sm mt-1">{errors.confirm_password.message}</span>
						)}
					</div>
				</div>

				{error && <div className="mb-4 text-rose-700 text-sm text-center">{error}</div>}

				<div className="flex justify-center">
					<Button
						type="submit"
						styles="w-full py-3"
						disabled={!isValid || isSubmitting || isLoading}
					>
						{isLoading ? "Resetting..." : "Reset Password"}
					</Button>
				</div>
			</form>
		</div>
	)
}
