import {
	MailIcon,
	PasswordIcon,
	ProfileIcon,
	EyeIcon,
	EyeOffIcon,
} from "@/assets/icons"
import { Button } from "@/shared/button"
import { Checkbox } from "@/shared/checkbox"
import { Input } from "@/shared/input"
import { useState } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"
import {
	PASSWORD_FIELD_HELPER_TEXT,
	VALIDATE_AGREEMENT,
	VALIDATE_AGREEMENT_REQUIRED,
	VALIDATE_CONFIRM_PASSWORD,
	VALIDATE_EMAIL,
	VALIDATE_USERNAME,
	VALIDATE_PASSWORD,
	EMAIL_MAX_TOTAL,
	PASSWORD_MAX_LENGTH,
} from "../../model/validation"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { Register } from "../../model/actions"
import type { IRegisterForm } from "../../model/types"
import { setPendingResendEmail } from "../../model/slice"
import { PasswordInputWithGenerator } from "@/shared/password-input"
import { SocialAuthButtons } from "../social-buttons/SocialAuthButtons" 

interface RegistrationFormProps {
	initialEmail?: string;
	onResend?: () => void;
	onYandexClick?: () => void; 
	onVKClick?: () => void; 
	isSocialLoading?: boolean;
}

export const RegistrationForm = ({
	initialEmail,
	onResend,
	onYandexClick,
	onVKClick,
	isSocialLoading,
}: RegistrationFormProps) => {
	const [showConfirm, setShowConfirm] = useState(false)

	const { error, success } = useAppSelector((state) => state.auth)

	const dispatch = useAppDispatch()

	const {
		register,
		handleSubmit,
		setValue,
		control,
		formState: { errors, isSubmitting, isValid },
		reset,
	} = useForm<IRegisterForm>({
		mode: "onTouched",
		defaultValues: {
			username: "",
			email: initialEmail ?? "",
			password: "",
			confirm_password: "",
			privacy_policy: false,
			data_processing: false,
		},
	})

	const email = useWatch({ control, name: "email" })
	const privacyPolicy = useWatch({ control, name: "privacy_policy" })
	const dataProcessing = useWatch({ control, name: "data_processing" })
	const agreementsAccepted = Boolean(privacyPolicy && dataProcessing)

	const onSubmit = async (data: IRegisterForm) => {
		const result = await dispatch(
			Register({
				email: data.email,
				username: data.username,
				password: data.password,
				confirm_password: data.confirm_password,
				privacy_policy: data.privacy_policy,
			})
		)
		if (Register.fulfilled.match(result)) {
			dispatch(setPendingResendEmail(data.email))
			reset()
		}
	}

	return (
		<form onSubmit={handleSubmit(onSubmit)} className="w-full flex flex-col gap-4">
			{success && (
				<div className="text-green-800 text-center">
					<p>{success}</p>
					<button
						type="button"
						onClick={() => onResend?.()}
						className="text-brand underline mt-2"
					>
						Resend confirmation email
					</button>
				</div>
			)}
			{error && <div className="text-red-800">{error}</div>}
			<Input
				{...register("username", VALIDATE_USERNAME)}
				styles="pl-9.5"
				type="text"
				placeholder="Your nickname"
				label="Nickname"
				autoComplete="nickname"
				leftIcon={<ProfileIcon />}
			/>
			{errors.username && <div className="text-red-700">{errors.username.message}</div>}
			<Input
				{...register("email", VALIDATE_EMAIL)}
				styles="pl-9.5"
				type="email"
				maxLength={EMAIL_MAX_TOTAL}
				placeholder="name@example.com"
				label="Email"
				autoComplete="username"
				leftIcon={<MailIcon />}
			/>
			{errors.email && <div className="text-red-700">{errors.email.message}</div>}

			<Controller
				name="password"
				control={control}
				rules={VALIDATE_PASSWORD}
				render={({ field }) => (
					<>
						<PasswordInputWithGenerator
							value={field.value || ""}
							onChange={field.onChange}
							onBlur={field.onBlur}
							onGenerate={(generatedPassword: string) => {
								setValue("confirm_password", generatedPassword, { shouldValidate: true })
							}}
							email={email}
							label="Password"
							placeholder="Minimum 12 characters"
							helperText={PASSWORD_FIELD_HELPER_TEXT}
							error={errors.password?.message}
							disabled={isSubmitting}
						/>
						{errors.password && <div className="text-red-700">{errors.password.message}</div>}
					</>
				)}
			/>

			<Input
				{...register("confirm_password", VALIDATE_CONFIRM_PASSWORD)}
				styles="pl-9.5"
				type={showConfirm ? "text" : "password"}
				maxLength={PASSWORD_MAX_LENGTH}
				placeholder="Repeat your password"
				label="Confirm Password"
				autoComplete="new-password"
				leftIcon={<PasswordIcon />}
				rightIcon={showConfirm ? <EyeOffIcon /> : <EyeIcon />}
				onClickRightIcon={() => setShowConfirm(!showConfirm)}
			/>
			{errors.confirm_password && <div className="text-red-700">{errors.confirm_password.message}</div>}

			{/* ✅ Одна кнопка Create Account */}
			<Button
				dataTestId="create-account-btn"
				type="submit"
				styles="w-full mt-4 py-3"
				variant="primary"
				disabled={!isValid || isSubmitting}
			>
				Create Account
			</Button>

			{/* ✅ Блок социальных кнопок – только один раз */}
			{onYandexClick && onVKClick && (
				<div className="flex flex-col gap-3 mt-2">
					<div className="relative flex items-center justify-center">
						<span className="relative z-10 bg-white px-4 text-sm text-text-secondary">
							or continue with
						</span>
						<div className="absolute inset-0 flex items-center border-b border-dividing-line" />
					</div>
					<SocialAuthButtons
						onYandexClick={onYandexClick}
						onVKClick={onVKClick}
						isLoading={isSocialLoading}
						disabled={!agreementsAccepted}
					/>
				</div>
			)}

			{/* ✅ Соглашения */}
			<div className="flex flex-col gap-2">
				<div className="flex flex-col gap-1">
					<Checkbox
						{...register("privacy_policy", VALIDATE_AGREEMENT)}
						checkbox="CircleCheckbox"
						label={(
							<p className="text-[#A3A3A3] text-[11px] lg:text-[14px]">
								I agree to the{" "}
								<a href="/privacy" className="text-blue-600" target="_blank" rel="noopener noreferrer">
									Privacy Policy
								</a>
							</p>
						)}
					/>
					{errors.privacy_policy && <div className="text-red-700">{errors.privacy_policy.message}</div>}
				</div>
				<div className="flex flex-col gap-1">
					<Checkbox
						{...register("data_processing", VALIDATE_AGREEMENT_REQUIRED)}
						checkbox="CircleCheckbox"
						label={(
							<p className="text-[#A3A3A3] text-[11px] lg:text-[14px]">
								I agree to the{" "}
								<a href="/terms" className="text-blue-600" target="_blank" rel="noopener noreferrer">
									Terms of Service
								</a>
							</p>
						)}
					/>
					{errors.data_processing && <div className="text-red-700">{errors.data_processing.message}</div>}
				</div>
			</div>
		</form>
	)
}
