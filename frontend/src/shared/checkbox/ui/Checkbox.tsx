import { CheckedIcon, UncheckedIcon } from "@/assets/icons"
import clsx from "clsx"
import type { InputHTMLAttributes, ReactNode } from "react"

interface ICheckboxProps extends InputHTMLAttributes<HTMLInputElement> {
	checkbox: "SquareCheckbox" | "CircleCheckbox"
	label?: string | ReactNode
	id?: string
	className?: string
}

export const Checkbox = ({ label, id, className, checkbox = "CircleCheckbox", ...props }: ICheckboxProps) => {
	return (
		<label
			htmlFor={id}
			className={clsx(
				"flex items-center cursor-pointer",
				checkbox === "SquareCheckbox"
					? "flex-row-reverse justify-between gap-4"
					: "gap-2",
				className,
			)}
		>
			<input type="checkbox" id={id} className="peer sr-only" {...props} />

			{/* Иконка "Пустой квадрат" — видна по умолчанию */}
			<div className="peer-checked:hidden block">
				{checkbox === "SquareCheckbox"
					? (
						<UncheckedIcon />
					)
					: (
						<div className="border-text-secondary rounded-full border w-4 h-4 lg:w-6 lg:h-6"></div>
					)}
			</div>

			{/* Иконка "Квадрат с галочкой" — видна только при checked */}
			<div className="peer-checked:block hidden">
				{checkbox === "SquareCheckbox"
					? (
						<CheckedIcon />
					)
					: (
						<div
							className={
								"rounded-full border w-4 h-4 lg:w-6 lg:h-6 border-background-button "
								+ "bg-background-button text-white flex items-center justify-center"
							}
						>
							<svg
								viewBox="0 0 24 24"
								className="w-3 h-3 lg:w-4 lg:h-4"
								fill="none"
								aria-hidden="true"
							>
								<path
									d="M20 6L9 17l-5-5"
									stroke="currentColor"
									strokeWidth="2.5"
									strokeLinecap="round"
									strokeLinejoin="round"
								/>
							</svg>
						</div>
					)}
			</div>
			{label}
		</label>
	)
}
