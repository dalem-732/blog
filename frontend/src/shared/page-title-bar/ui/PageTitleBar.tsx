import type React from "react"

type TypeHeaderPageProps = {
	leftContent?: string | React.ReactNode;
	mainText?: string | React.ReactNode;
	button?: React.ReactNode;
}

export const PageTitleBar = ({ leftContent, mainText, button }: TypeHeaderPageProps )=> {
	return (
		<div
			className={
				"w-full min-w-0 bg-background grid grid-cols-[auto_minmax(0,1fr)_auto] "
				+ "items-center gap-2"
			}
		>
			<div className="flex justify-start min-w-0">{leftContent}</div>
			<div className="text-center min-w-0 truncate">{mainText}</div>
			<div className="flex flex-wrap gap-2 md:gap-4 justify-end min-w-0">{button}</div>
		</div>
	)
}