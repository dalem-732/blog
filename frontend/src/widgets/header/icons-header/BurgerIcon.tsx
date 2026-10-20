import React from "react"

interface IconProps {
	className?: string;
	stroke?: string;
	strokeWidth?: number | string;
}

export const BurgerIcon: React.FC<IconProps> = ({ 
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
				d="M4 6h16M4 12h16M4 18h16"
			/>
		</svg>
	)
}