import React from "react"

interface IconProps {
	className?: string;
	stroke?: string;
	strokeWidth?: number | string;
}

export const SearchIcon: React.FC<IconProps> = ({ 
	className = "w-6 h-6", 
	stroke = "currentColor", 
	strokeWidth = 2 
}) => {
	return (
		<svg 
			className={className} 
			fill="none" 
			stroke={stroke} 
			viewBox="0 0 24 24"
		>
			<path
				strokeLinecap="round"
				strokeLinejoin="round"
				strokeWidth={strokeWidth}
				d="M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16m10 2-4.35-4.35"
			/>
		</svg>
	)
}