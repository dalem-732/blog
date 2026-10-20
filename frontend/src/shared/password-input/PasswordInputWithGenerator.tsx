import { EyeIcon, EyeOffIcon, PasswordIcon } from "@/assets/icons"
import { Input } from "@/shared/input"
import { generateSecurePassword } from "@/shared/utils/passwordGenerator"
import { useState } from "react"

interface PasswordInputWithGeneratorProps {
	value: string
	onChange: (value: string) => void
	onBlur?: () => void
	onGenerate?: (password: string) => void
	label?: string
	placeholder?: string
	email?: string
	disabled?: boolean
	error?: string
	helperText?: string
	maxLength?: number
	/** Settings-style: link above field, no label row. */
	compactLabel?: boolean
	generateLinkLabel?: string
	/** Keep "new-password" so browsers offer password generation. */
	autoComplete?: "new-password" | "current-password"
}

const defaultLabelClassName
	= "capitalize text-sm text-text-primary md:text-tablet-small lg:text-lg"

const randomizeButtonClassName
	= "text-brand hover:underline cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"

export const PasswordInputWithGenerator = ({
	value,
	onChange,
	onBlur,
	onGenerate,
	label = "Password",
	placeholder = "●●●●●●●●●●●",
	email,
	disabled,
	error,
	helperText,
	maxLength = 100,
	compactLabel = false,
	generateLinkLabel = "Randomize",
	autoComplete = "new-password",
}: PasswordInputWithGeneratorProps) => {
	const [showPassword, setShowPassword] = useState(false)

	const handleGenerate = () => {
		const newPassword = generateSecurePassword(email)
		onChange(newPassword)
		onGenerate?.(newPassword)
	}

	return (
		<div className="flex flex-col gap-2">
			{compactLabel
				? (
					<button
						type="button"
						onClick={handleGenerate}
						className={`text-xs self-start text-left ${randomizeButtonClassName}`}
						disabled={disabled}
					>
						{generateLinkLabel}
					</button>
				)
				: (
					<div className="flex items-center justify-between gap-2">
						<label className={defaultLabelClassName} htmlFor="password">
							{label}
						</label>
						<button
							type="button"
							onClick={handleGenerate}
							className={`text-sm shrink-0 ${randomizeButtonClassName}`}
							disabled={disabled}
						>
							{generateLinkLabel}
						</button>
					</div>
				)}
			<Input
				type={showPassword ? "text" : "password"}
				name="password"
				autoComplete={autoComplete}
				placeholder={placeholder}
				value={value}
				maxLength={maxLength}
				onChange={(e) => onChange(e.target.value)}
				onBlur={onBlur}
				disabled={disabled}
				error={error}
				helperText={helperText}
				leftIcon={<PasswordIcon />}
				rightIcon={showPassword ? <EyeOffIcon /> : <EyeIcon />}
				onClickRightIcon={() => setShowPassword(!showPassword)}
				styles="pl-9.5"
			/>
		</div>
	)
}
