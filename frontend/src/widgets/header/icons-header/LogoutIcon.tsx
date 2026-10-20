import React from "react"

interface IconProps {
	className?: string;
	stroke?: string;
	strokeWidth?: number | string;
}

export const LogoutIcon: React.FC<IconProps> = ({ 
	className = "w-5 h-5", 
	stroke = "currentColor", 
	strokeWidth = 1.8 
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
				d="M13.5 2.7h3.6a1.8 1.8 0 0 1 1.8 1.8v12.6a1.8 1.8 0 0 1-1.8 1.8h-3.6M9 15.3l4.5-4.5L9 6.3m4.5 4.5H2.7"
			/>
		</svg>
	)
}