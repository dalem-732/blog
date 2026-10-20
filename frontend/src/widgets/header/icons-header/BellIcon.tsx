import React from "react"

interface BellIconProps {
	className?: string;
	stroke?: string;
}

export const BellIcon: React.FC<BellIconProps> = ({ className, stroke = "#1a1a1a" }) => {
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
				d="M13.73 21.002a2 2 0 0 1-3.46 0m7.73-13a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"
			/>
		</svg>
	)
}