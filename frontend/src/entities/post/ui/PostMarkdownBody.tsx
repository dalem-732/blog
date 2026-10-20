import Markdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { baseMarkdownComponents } from "./markdownComponents"

interface PostMarkdownBodyProps {
	content: string
	className?: string
}

export const PostMarkdownBody = ({ content, className }: PostMarkdownBodyProps) => (
	<div className={className ?? "font-family text-text-primary break-words"}>
		<Markdown remarkPlugins={[remarkGfm]} components={baseMarkdownComponents}>
			{content}
		</Markdown>
	</div>
)
