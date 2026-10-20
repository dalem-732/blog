export interface PostTextSegment {
	type: "text"
	value: string
}

export interface PostHashtagSegment {
	type: "hashtag"
	value: string
	tag: string
}

export type PostSegment = PostTextSegment | PostHashtagSegment

const HASHTAG_PATTERN = /(?<!\w)#(\w+)/g

export const parseHashtags = (text: string): PostSegment[] => {
	if (!text) {
		return []
	}

	const segments: PostSegment[] = []
	let lastIndex = 0

	for (const match of text.matchAll(HASHTAG_PATTERN)) {
		const matchStart = match.index ?? 0
		const matchText = match[0]

		if (matchStart > lastIndex) {
			segments.push({ type: "text", value: text.slice(lastIndex, matchStart) })
		}

		segments.push({ type: "hashtag", value: matchText, tag: match[1] })
		lastIndex = matchStart + matchText.length
	}

	if (lastIndex < text.length) {
		segments.push({ type: "text", value: text.slice(lastIndex) })
	}

	return segments
}

export const getHashtagSearchHref = (tag: string): string =>
	`/?search=${encodeURIComponent("#" + tag)}`

