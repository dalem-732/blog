import React from "react"

interface UserIconProps {
	className?: string;
	stroke?: string;
}

export const UserIcon: React.FC<UserIconProps> = ({ className, stroke = "#1a1a1a" }) => {
	return (
		<svg 
			className={className}
			xmlns="http://www.w3.org/2000/svg" 
			width="24" 
			height="24" 
			fill="none" 
			viewBox="0 0 24 24"
		>
			<path
				stroke={stroke}
				strokeLinecap="round"
				strokeLinejoin="round"
				strokeWidth="2"
				d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2m7-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8"
			/>
		</svg>
	)
}