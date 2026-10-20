import React from "react"

interface IconProps {
	className?: string;
	stroke?: string;
	strokeWidth?: number | string;
}

export const PlusIcon: React.FC<IconProps> = ({ 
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
				d="M10.8 2.7v16.2m-8.1-8.1h16.2"
			/>
		</svg>
	)
}