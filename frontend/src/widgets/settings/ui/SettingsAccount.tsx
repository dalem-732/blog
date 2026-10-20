// src/widgets/settings/ui/SettingsAccount.tsx
import { EyeIcon, EyeOffIcon, PasswordIcon } from "@/assets/icons"
import { changePassword, setPassword, deleteAccount } from "@/entities/user/model/actions"
import { PASSWORD_CHANGE_ERROR_FALLBACK } from "@/entities/user/model/map-password-change-api-error"
import {
	PASSWORD_FIELD_HELPER_TEXT,
	VALIDATE_CONFIRM_PASSWORD,
	VALIDATE_PASSWORD,
	PASSWORD_MAX_LENGTH,
	type PasswordFieldForm,
} from "@/features/auth/model/validation"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { Accordion } from "@/shared/accordion/Accordion"
import { Button } from "@/shared/button"
import { Input } from "@/shared/input"
import { PasswordInputWithGenerator } from "@/shared/password-input"
import { useCallback, useEffect, useState } from "react"
import { Controller, useForm } from "react-hook-form"
import { useNavigate } from "react-router"

type PasswordForm = PasswordFieldForm & {
	current_password?: string
	email: string
}

export const SettingsAccount = () => {
	const dispatch = useAppDispatch()
	const navigate = useNavigate()
	const currentUser = useAppSelector((state) => state.user.user)
	const hasPassword = currentUser?.has_password ?? false

	const [showCurrent, setShowCurrent] = useState(false)
	const [showConfirm, setShowConfirm] = useState(false)
	const [showDelete, setShowDelete] = useState(false)
	const [serverError, setServerError] = useState<string | null>(null)
	const [successMessage, setSuccessMessage] = useState<string | null>(null)
	const [isLoading, setIsLoading] = useState(false)
	const [deletePassword, setDeletePassword] = useState("")
	const [deleteError, setDeleteError] = useState<string | null>(null)
	const [isDeleting, setIsDeleting] = useState(false)

	const {
		register,
		handleSubmit,
		reset,
		setValue,
		control,
		formState: { errors, isValid },
	} = useForm<PasswordForm>({
		mode: "onTouched",
		defaultValues: {
			current_password: "",
			password: "",
			confirm_password: "",
			email: currentUser?.email || "",
		},
	})

	useEffect(() => {
		if (currentUser?.email) {
			setValue("email", currentUser.email)
		}
	}, [currentUser, setValue])

	const onSubmit = useCallback(
		async (data: PasswordForm) => {
			setServerError(null)
			setSuccessMessage(null)
			setIsLoading(true)

			try {
				if (hasPassword) {
					await dispatch(
						changePassword({
							current_password: data.current_password || "",
							new_password: data.password,
							confirm_password: data.confirm_password,
						}),
					).unwrap()
				} else {
					await dispatch(
						setPassword({
							new_password: data.password,
							confirm_password: data.confirm_password,
						}),
					).unwrap()
				}

				const message = hasPassword
					? "Password updated successfully!"
					: "Password set successfully!"
				setSuccessMessage(message)
				reset({
					current_password: "",
					password: "",
					confirm_password: "",
					email: currentUser?.email || "",
				})
			} catch (error) {
				if (typeof error === "string") {
					setServerError(error)
				} else {
					setServerError(PASSWORD_CHANGE_ERROR_FALLBACK)
				}
			} finally {
				setIsLoading(false)
			}
		},
		[hasPassword, dispatch, reset, currentUser],
	)

	const handleDeleteAccount = async () => {
		if (!deletePassword.trim()) {
			setDeleteError("Please enter your current password.")
			return
		}
		setDeleteError(null)
		setIsDeleting(true)
		try {
			await dispatch(deleteAccount({ current_password: deletePassword })).unwrap()
			navigate("/")
		} catch (error) {
			if (typeof error === "string") {
				setDeleteError(error)
			} else {
				setDeleteError("An unexpected error occurred. Please try again.")
			}
		} finally {
			setIsDeleting(false)
		}
	}

	const handleCancel = () => {
		setDeletePassword("")
		setDeleteError(null)
	}

	return (
		<div className="w-full md:w-50">
			<h3 className="mb-4">Account</h3>
			<div className="text-sm flex flex-col gap-4.5">
				<Accordion title={hasPassword ? "Change Password" : "Set Password"}>
					<form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4 mt-2">
						{/* Видимый для менеджера паролей идентификатор аккаунта:
						    без него браузер не свяжет новый пароль с логином. */}
						<input
							type="text"
							{...register("email")}
							autoComplete="username"
							readOnly
							tabIndex={-1}
							hidden
						/>
						<div className="flex flex-col gap-3">
							{hasPassword && (
								<div className="flex flex-col gap-2">
									<Input
										{...register("current_password", {
											required: "Field cannot be empty.",
										})}
										name="current_password"
										type={showCurrent ? "text" : "password"}
										autoComplete="current-password"
										placeholder="Current Password"
										leftIcon={<PasswordIcon />}
										styles="pl-9.5"
										onClickRightIcon={() => setShowCurrent(!showCurrent)}
										rightIcon={showCurrent ? <EyeOffIcon /> : <EyeIcon />}
										error={errors.current_password?.message}
									/>
									{errors.current_password && (
										<div className="text-red-700">{errors.current_password.message}</div>
									)}
								</div>
							)}

							<Controller
								name="password"
								control={control}
								rules={VALIDATE_PASSWORD}
								render={({ field }) => (
									<div className="flex flex-col gap-2">
										<PasswordInputWithGenerator
											compactLabel
											generateLinkLabel="Generate New Password"
											value={field.value || ""}
											onChange={field.onChange}
											onBlur={field.onBlur}
											onGenerate={(generatedPassword: string) => {
												setValue(
													"confirm_password",
													generatedPassword,
													{ shouldValidate: true }
												)
											}}
											email={currentUser?.email}
											placeholder="New Password"
											helperText={PASSWORD_FIELD_HELPER_TEXT}
											error={errors.password?.message}
											disabled={isLoading}
										/>
										{errors.password && (
											<div className="text-red-700">{errors.password.message}</div>
										)}
									</div>
								)}
							/>

							<div className="flex flex-col gap-2">
								<Input
									{...register("confirm_password", VALIDATE_CONFIRM_PASSWORD)}
									name="confirm_password"
									type={showConfirm ? "text" : "password"}
									autoComplete="new-password"
									maxLength={PASSWORD_MAX_LENGTH}
									placeholder="Confirm"
									leftIcon={<PasswordIcon />}
									styles="pl-9.5"
									onClickRightIcon={() => setShowConfirm(!showConfirm)}
									rightIcon={showConfirm ? <EyeOffIcon /> : <EyeIcon />}
									error={errors.confirm_password?.message}
								/>
								{errors.confirm_password && (
									<div className="text-red-700">{errors.confirm_password.message}</div>
								)}
							</div>
						</div>

						{serverError && <div className="text-rose-700 text-sm">{serverError}</div>}
						{successMessage && <div className="text-green-600 text-sm">{successMessage}</div>}

						<div className="mt-2">
							<Button
								type="submit"
								variant="primary"
								disabled={!isValid || isLoading}
								fullWidth={true}
							>
								{isLoading
									? hasPassword
										? "Updating..."
										: "Setting..."
									: hasPassword
										? "Update Password"
										: "Set Password"}
							</Button>
						</div>
					</form>
				</Accordion>

				<Accordion title="Delete Account">
					<div className="flex flex-col gap-2">
						<p className="w-75 text-xs lg:w-80">
							Your account and all associated data will be permanently deleted. This cannot be undone.
						</p>
						<Input
							name="delete_current_password"
							type={showDelete ? "text" : "password"}
							autoComplete="current-password"
							placeholder="Current Password"
							leftIcon={<PasswordIcon />}
							styles="pl-9.5"
							value={deletePassword}
							onChange={(e) => setDeletePassword(e.target.value)}
							onClickRightIcon={() => setShowDelete(!showDelete)}
							rightIcon={showDelete ? <EyeOffIcon /> : <EyeIcon />}
						/>
						{deleteError && <div className="text-rose-700 text-sm">{deleteError}</div>}
						<p className="w-75 text-xs">
							To permanently delete your account, please enter your current password.
						</p>
						<div className="flex flex-wrap gap-2 w-full max-w-90">
							<Button variant="primary" onClick={handleCancel} disabled={isDeleting}>
								Cancel
							</Button>
							<Button
								hiddenOn="desktop"
								variant="secondary"
								onClick={handleDeleteAccount}
								disabled={isDeleting || !deletePassword.trim()}
							>
								{isDeleting ? "Deleting..." : "Delete Permanently"}
							</Button>
							<Button
								hiddenOn="mobile"
								fullWidth={true}
								variant="secondary"
								onClick={handleDeleteAccount}
								disabled={isDeleting || !deletePassword.trim()}
							>
								{isDeleting ? "Deleting..." : "Permanently Delete My Account"}
							</Button>
						</div>
					</div>
				</Accordion>
			</div>
		</div>
	)
}