import React from "react"

interface EditIconProps {
	className?: string;
}

export const EditIcon: React.FC<EditIconProps> = ({ className }) => {
	return (
		<svg 
			className={className} 
			viewBox="0 0 24 24" 
			fill="none" 
			xmlns="http://www.w3.org/2000/svg"
		>
			<path
				stroke="#1a1a1a"
				strokeLinecap="round"
				strokeLinejoin="round"
				strokeWidth="2"
				d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"
			/>
			<path
				stroke="#1a1a1a"
				strokeLinecap="round"
				strokeLinejoin="round"
				strokeWidth="2"
				d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4z"
			/>
		</svg>
	)
}