import Markdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { hashtagMarkdownComponents } from "./markdownComponents"

interface PostRichContentProps {
	content: string
	className?: string
}

export const PostRichContent = ({ content, className }: PostRichContentProps) => (
	<div className={className ?? "font-family text-text-primary break-words"}>
		<Markdown remarkPlugins={[remarkGfm]} components={hashtagMarkdownComponents}>
			{content}
		</Markdown>
	</div>
)