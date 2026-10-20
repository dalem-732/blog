import React from "react"

interface EnvelopeIconProps {
	className?: string
	stroke?: string
}

export const EnvelopeIcon: React.FC<EnvelopeIconProps> = ({
	className = "w-4 h-4",
	stroke = "#727072",
}) => {
	return (
		<svg
			className={className}
			fill="none"
			height="14"
			viewBox="0 0 18 14"
			width="18"
			xmlns="http://www.w3.org/2000/svg"
		>
			<path
				d="M15.1502 0.75H2.35024C1.46659 0.75 0.750244 1.42157 0.750244 2.25V11.25
					C0.750244 12.0784 1.46659 12.75 2.35024 12.75H15.1502C16.0339 12.75 16.7502 12.0784
					16.7502 11.25V2.25C16.7502 1.42157 16.0339 0.75 15.1502 0.75Z"
				stroke={stroke}
				strokeLinecap="round"
				strokeLinejoin="round"
				strokeWidth="1.5"
			/>
			<path
				d="M16.7502 3.51929L9.57424 7.02931C9.32726 7.14842 9.0417 7.21159 8.75024 7.21159
					C8.45879 7.21159 8.17323 7.14842 7.92624 7.02931L0.750244 3.51929"
				stroke={stroke}
				strokeLinecap="round"
				strokeLinejoin="round"
				strokeWidth="1.5"
			/>
		</svg>
	)
}