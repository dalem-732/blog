import React from "react"

interface AdminUserIconProps {
	className?: string
	stroke?: string
}

export const AdminUserIcon: React.FC<AdminUserIconProps> = ({ className, stroke = "#1a1a1a" }) => {
	return (
		<svg
			className={className}
			xmlns="http://www.w3.org/2000/svg"
			width="24"
			height="24"
			fill="none"
			viewBox="0 0 24 24"
			aria-hidden="true"
		>
			<path
				stroke={stroke}
				strokeLinecap="round"
				strokeLinejoin="round"
				strokeWidth="2"
				d="M5.5 19.6 2 6.4 7.5 14.3 12 2.4 16.5 14.3 22 6.4 18.5 19.6H5.5"
			/>
		</svg>
	)
}
