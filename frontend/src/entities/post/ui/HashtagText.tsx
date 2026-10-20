interface HashtagTextProps {
	tag: string
	className?: string
}

export const HashtagText = ({ tag, className }: HashtagTextProps) => (
	<span className={className ?? "text-brand"}>#{tag}</span>
)
