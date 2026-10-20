import { Link } from "react-router"
import { getHashtagSearchHref } from "../model/parseHashtags"

interface HashtagLinkProps {
	tag: string
	className?: string
}

export const HashtagLink = ({ tag, className }: HashtagLinkProps) => (
	<Link
		to={getHashtagSearchHref(tag)}
		className={className ?? "text-brand hover:underline"}
	>
		#{tag}
	</Link>
)