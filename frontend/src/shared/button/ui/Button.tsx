import type { ReactNode } from "react"
import clsx from "clsx"

type TypeButtonProps = {
	dataTestId?: string
	variant?: "primary" | "secondary"
	type?: "button" | "submit" | "reset"
	form?: string
	children: ReactNode
	onClick?: () => void
	size?: "default" | "small" | "big"
	disabled?: boolean
	padding?: "default" | "medium"
	fullWidth?: boolean
	hiddenOn?: "desktop" | "mobile"
	styles?: string
	border?: boolean
}

export const Button = ({
	variant = "primary",
	type = "button",
	children,
	size = "default",
	padding = "default",
	disabled,
	fullWidth,
	hiddenOn,
	styles,
	onClick,
	border,
	form,
	dataTestId
}: TypeButtonProps) => {
	const base
		= "inline-flex flex-wrap items-center justify-center text-center box-border max-w-full h-auto "
			+ "rounded-md text-sm font-family leading-snug whitespace-normal [overflow-wrap:anywhere] "
			+ "transition-colors duration-400 ease-in-out px-3 [&>*]:max-w-full [&>*]:whitespace-normal"
	const paddings = {
		default: "py-2",
		medium: "py-4",
	}
	const variants = {
		primary: "text-text-main-button bg-background-button shadow-button",
		secondary:
			"bg-transparent text-text-primary border-border-main "
			+ (border ? "" : "border ")
			+ "hover:border-border-button-hover",
	}
	const sizes = {
		default: "w-fit min-w-35",
		small: "w-fit min-w-19",
		big: "w-fit min-w-62.5",
	}
	const disabledStyles
		= "cursor-no-drop text-text-noactive border-background-noactive-button bg-background-noactive-button disabled"

	return (
		<button
			data-testid={dataTestId}
			type={type}
			form={form}
			disabled={disabled}
			className={clsx(
				base,
				paddings[padding],
				!fullWidth && sizes[size],
				!fullWidth && "shrink-0",
				variants[variant],
				disabled && disabledStyles,
				!disabled && variant === "primary" && "cursor-pointer hover:bg-background-button-hover",
				!disabled && variant === "secondary" && "cursor-pointer",
				fullWidth && "w-full min-w-0",
				hiddenOn === "desktop" && "lg:hidden",
				hiddenOn === "mobile" && "hidden lg:inline-flex",
				styles,
			)}
			onClick={onClick}
		>
			{children}
		</button>
	)
}
