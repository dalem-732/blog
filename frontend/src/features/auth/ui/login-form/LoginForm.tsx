import {
	EyeIcon,
	EyeOffIcon,
	MailIcon,
	PasswordIcon,
} from "@/assets/icons"
import { Button } from "@/shared/button"
import { Input } from "@/shared/input"
import { useState } from "react"
import type { ILogin } from "../../model/types"
import { useForm } from "react-hook-form"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { Login, LOGIN_EMAIL_NOT_CONFIRMED_MESSAGE } from "../../model/actions"
import { useNavigate, useLocation } from "react-router"
import { setIsOpenModal, setPendingRedirectPath } from "../../model/slice"
import {
	trimEmail,
	VALIDATE_LOGIN_PASSWORD,
	VALIDATE_LOGIN_EMAIL,
	EMAIL_MAX_TOTAL,
	PASSWORD_MAX_LENGTH,
} from "../../model/validation"

interface LoginFormProps {
	onForgotPassword?: () => void;
	onResendConfirmation?: (email: string) => void;
	onEmailChange?: (email: string) => void;
	initialEmail?: string;
}

export const LoginForm = ({
	onForgotPassword,
	onResendConfirmation,
	onEmailChange,
	initialEmail,
}: LoginFormProps) => {
	const [showPassword, setShowPassword] = useState(false)
	const { error, protectedRoutePendingKey, pendingRedirectPath } = useAppSelector(
		(state) => state.auth,
	)

	const dispatch = useAppDispatch()
	const {
		handleSubmit,
		register,
		reset,
		getValues,
		formState: { errors, isSubmitting, isValid },
	} = useForm<ILogin>({
		mode: "onTouched",
		defaultValues: {
			email: initialEmail ?? "",
			password: "",
		},
	})

	const navigate = useNavigate()
	const location = useLocation()

	const onSubmit = async (data: ILogin) => {
		onEmailChange?.(data.email)
		const result = await dispatch(Login(data))
		if (Login.fulfilled.match(result)) {
			// Пользователь уже загружен внутри Login (GET /users/me подтверждает
			// сессию) — повторный запрос не нужен.
			const redirectTo
				= protectedRoutePendingKey
        ?? pendingRedirectPath
        ?? `${location.pathname}${location.search}`
			if (pendingRedirectPath) {
				dispatch(setPendingRedirectPath(null))
			}
			navigate(redirectTo, { replace: true })
			dispatch(setIsOpenModal(false))
			reset()
		}
	}

	const renderLoginError = () => {
		if (!error) return null
		if (error === LOGIN_EMAIL_NOT_CONFIRMED_MESSAGE) {
			return (
				<div className="mb-4 text-sm">
					<p className="text-rose-700">{error}</p>
					{onResendConfirmation && (
						<button
							type="button"
							className="text-text-secondary text-sm hover:underline cursor-pointer mt-1"
							onClick={() =>
								onResendConfirmation(trimEmail(getValues("email")))
							}
						>
							Resend confirmation email
						</button>
					)}
				</div>
			)
		}
		return <div className="mb-4 text-rose-700 text-sm">{error}</div>
	}

	const emailRegistration = register("email", {
		...VALIDATE_LOGIN_EMAIL,
		onChange: (event) => onEmailChange?.(event.target.value),
	})

	return (
		<div className="flex flex-col items-center">
			<form className="w-full flex flex-col" onSubmit={handleSubmit(onSubmit)}>
				<div className="mb-3 flex flex-col gap-4">
					<Input
						{...emailRegistration}
						leftIcon={<MailIcon />}
						maxLength={EMAIL_MAX_TOTAL}
						placeholder="name@example.com"
						label="Email"
						type="email"
						autoComplete="username"
						styles="pl-9.5"
					/>
					{errors.email && (
						<div className="text-red-700">{errors.email.message}</div>
					)}
					<div className="flex flex-col">
						<Input
							{...register("password", VALIDATE_LOGIN_PASSWORD)}
							leftIcon={<PasswordIcon />}
							maxLength={PASSWORD_MAX_LENGTH}
							onClickRightIcon={() => setShowPassword(!showPassword)}
							rightIcon={showPassword ? <EyeOffIcon /> : <EyeIcon />}
							placeholder="●●●●●●●●●●●"
							label="Password"
							type={showPassword ? "text" : "password"}
							autoComplete="current-password"
							styles="pl-9.5"
						/>
						{errors.password && (
							<div className="text-red-700">{errors.password.message}</div>
						)}
					</div>
					{renderLoginError()}
					<div className="mb-4 flex justify-end">
						<button
							type="button"
							className="text-text-secondary text-sm hover:underline cursor-pointer"
							onClick={() => onForgotPassword?.()}
						>
							Forgot password?
						</button>
					</div>
				</div>

				<div className="flex justify-center">
					<Button
						dataTestId="sign-in-btn"
						type="submit"
						styles="w-full py-3"
						disabled={!isValid || isSubmitting}
					>
						Sign In
					</Button>
				</div>
			</form>
		</div>
	)
}
