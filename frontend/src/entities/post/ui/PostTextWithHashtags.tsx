import { Fragment } from "react"
import { parseHashtags } from "../model/parseHashtags"
import { HashtagLink } from "./HashtagLink"
import { HashtagText } from "./HashtagText"

interface PostTextWithHashtagsProps {
	text: string
	className?: string
	/** false — только подсветка (#tag), без Link (например превью внутри карточки поста). */
	linkHashtags?: boolean
}

export const PostTextWithHashtags = ({
	text,
	className,
	linkHashtags = true,
}: PostTextWithHashtagsProps) => {
	const segments = parseHashtags(text)

	return (
		<span className={className}>
			{segments.map((segment, index) =>
				segment.type === "hashtag"
					? linkHashtags
						? (
							<HashtagLink key={index} tag={segment.tag} />
						)
						: (
							<HashtagText key={index} tag={segment.tag} />
						)
					: (
						<Fragment key={index}>{segment.value}</Fragment>
					),
			)}
		</span>
	)
}