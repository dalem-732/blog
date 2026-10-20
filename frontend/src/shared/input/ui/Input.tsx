import clsx from "clsx"
import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react"

interface IInputProps extends InputHTMLAttributes<HTMLInputElement> {
	type: "text" | "number" | "password" | "email"
	name: string
	rightIcon?: ReactNode
	leftIcon?: ReactNode
	label?: string
	disabled?: boolean
	onClickRightIcon?: () => void
	onClickLeftIcon?: () => void
	error?: string
	styles?: string
	helperText?: string
	iconPosition?: "left" | "right"
}

const iconButtonClassName
	= "absolute top-1/2 -translate-y-1/2 border-0 bg-transparent p-0 "
	+ "text-text-secondary cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"

const iconSpanClassName
	= "absolute top-1/2 -translate-y-1/2 text-text-secondary pointer-events-none"

export const Input = forwardRef<HTMLInputElement, IInputProps>(
	(
		{
			type,
			rightIcon,
			leftIcon,
			error,
			name,
			label,
			onClickRightIcon,
			onClickLeftIcon,
			disabled = false,
			styles,
			helperText,
			iconPosition,
			...props
		},
		ref,
	) => {
		return (
			<div className="flex flex-col gap-2">
				<label className="capitalize text-sm text-text-primary md:text-tablet-small lg:text-lg" htmlFor={name}>
					{label}
				</label>
				<div className="relative" data-icon-position={iconPosition}>
					<input
						className={clsx(
							"border border-border-profile p-2 rounded-md text-sm w-full",
							disabled
								? "bg-border-gray text-text-secondary cursor-not-allowed"
								: "text-text-primary",
							error && "border-red-500",
							styles,
						)}
						type={type}
						id={name}
						name={name}
						disabled={disabled}
						ref={ref}
						{...props}
					/>
					{leftIcon
						&& (onClickLeftIcon
							? (
								<button
									type="button"
									className={`${iconButtonClassName} left-2`}
									onClick={onClickLeftIcon}
									disabled={disabled}
								>
									{leftIcon}
								</button>
							)
							: (
								<span className={`${iconSpanClassName} left-2`}>
									{leftIcon}
								</span>
							))}
					{rightIcon
						&& (onClickRightIcon
							? (
								<button
									type="button"
									className={`${iconButtonClassName} right-2`}
									onClick={onClickRightIcon}
									disabled={disabled}
								>
									{rightIcon}
								</button>
							)
							: (
								<span className={`${iconSpanClassName} right-2`}>
									{rightIcon}
								</span>
							))}
				</div>
				{helperText && (
					<p className="text-xs md:text-sm text-text-secondary leading-snug">
						{helperText}
					</p>
				)}
			</div>
		)
	},
)
