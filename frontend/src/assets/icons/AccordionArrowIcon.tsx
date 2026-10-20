interface AccordionArrowIconProps {
	className?: string
}

export const AccordionArrowIcon = ({ className }:AccordionArrowIconProps) => {
	return (
		<div
			className={
				`relative w-6 h-6 transition-transform duration-300 group-open:rotate-180 ${className}`
			}
		>
			<div
				className={
					"absolute top-1/2 left-1/2 w-3 border-b-2 border-black "
					+ "-translate-x-[80%] rotate-45 rounded-sm"
				}
			/>
			<div
				className={
					"absolute top-1/2 left-1/2 w-3 border-b-2 border-black "
					+ "-translate-x-[20%] -rotate-45 rounded-sm"
				}
			/>
		</div>
	)
}