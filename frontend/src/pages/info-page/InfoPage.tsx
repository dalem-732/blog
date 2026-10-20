import React from "react"

interface InfoPageProps {
	title: string;
	content: string | string[] | React.ReactNode;
}

// DM Serif Display не содержит кириллицу. В заголовке с русским текстом
// латиница осталась бы серифной, а кириллица падала бы в системный sans —
// внутри одной строки получались бы два разных шрифта. Такие заголовки
// рисуем основным шрифтом, как остальной текст страницы.
const hasCyrillic = (value: string) => /[\u0400-\u04FF]/.test(value)

export const InfoPage = ({ title, content }: InfoPageProps) => {
	const renderContent = () => {
		if (Array.isArray(content)) {
			return content.map((paragraph, index) => (
				<p key={index} className="text-base text-text-secondary mb-4">
					{paragraph}
				</p>
			))
		}
		if (typeof content === "string") {
			return <p className="text-base text-text-secondary">{content}</p>
		}
		return content
	}

	return (
		<div className="flex gap-9 p-4 bg-background w-full">
			<div
				className={
					"flex flex-col gap-4 p-4 w-full border-border-gray rounded-lg shadow-soft "
					+ "bg-white overflow-x-hidden text-text-primary"
				}
			>
				<h1
					className={
						"text-2xl font-normal md:text-3xl lg:text-4xl mb-2 "
						+ (hasCyrillic(title) ? "font-family" : "font-secondary")
					}
				>
					{title}
				</h1>
				<div className="border-b border-[#E2E8F0] pb-4 mb-2" />
				<div className="flex flex-col gap-2">{renderContent()}</div>
			</div>
		</div>
	)
}