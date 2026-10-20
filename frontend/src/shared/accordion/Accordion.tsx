import { AccordionArrowIcon } from "@/assets/icons"
import { useState, type ReactNode } from "react"

interface AccordionProps {
	title: string
	children: ReactNode
	className?: string
}

export const Accordion = ({ title, children, className }: AccordionProps) => {
	const [isOpen, setIsOpen] = useState(false)
	return (
		<div className={`${className} group`}>
			<button
				type="button"
				onClick={() => setIsOpen(!isOpen)}
				className="w-full list-none flex items-center justify-between cursor-pointer gap-2"
			>
				<span>{title}</span>
				<AccordionArrowIcon className={`${isOpen ? "rotate-180" : ""}`} />
			</button>
			<div
				className={`
                transition-all duration-500 ease-out
                ${
		isOpen
			? "opacity-100 translate-y-0 visible h-auto mt-2"
			: "opacity-0 -translate-y-2 invisible h-0 overflow-hidden"
		}
            `}
			>
				<div className="text-sm flex flex-col gap-2 my-2 py-2">{children}</div>
			</div>
		</div>
	)
}
