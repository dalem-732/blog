import type { ReactNode } from "react"

interface HeaderButtonProps {
	onClick?: () => void
	className?: string
	title?: string
	children: ReactNode
	disabled?: boolean
	dataTestId?: string
}

export const HeaderButton = ({
	onClick,
	className = "",
	title,
	children,
	disabled = false,
	dataTestId,
}: HeaderButtonProps) => {
	return (
		<button
			onClick={onClick}
			title={title}
			data-testid={dataTestId}
			disabled={disabled}
			className={`w-9 h-9 flex items-center justify-center rounded-md ${className}`}
		>
			{children}
		</button>
	)
}
