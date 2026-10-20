import { stripHtmlTags } from "./sanitizePostContent"

const FENCED_CODE_BLOCK = /```[\s\S]*?```/g
const IMAGE_MARKDOWN = /!\[([^\]]*)]\([^)]*\)/g
const LINK_MARKDOWN = /\[([^\]]+)]\([^)]*\)/g
const HEADING_MARKDOWN = /^#{1,6}\s+/gm
const BLOCKQUOTE_MARKDOWN = /^>\s?/gm
const HR_MARKDOWN = /^(\*{3,}|-{3,}|_{3,})\s*$/gm
const UNORDERED_LIST_MARKDOWN = /^\s*[-+*]\s+/gm
const ORDERED_LIST_MARKDOWN = /^\s*\d+\.\s+/gm
const STRIKETHROUGH_MARKDOWN = /~~([^~]+)~~/g
const BOLD_MARKDOWN = /\*\*([^*]+)\*\*|__([^_]+)__/g
const ITALIC_MARKDOWN = /(?<!\*)\*([^*]+)\*(?!\*)|(?<!_)_([^_]+)_(?!_)/g
const INLINE_CODE_MARKDOWN = /`([^`]+)`/g
const EXTRA_BLANK_LINES = /\n{3,}/g

export const stripMarkdownForPreview = (text: string): string => {
	if (!text) {
		return ""
	}

	let result = stripHtmlTags(text)

	result = result.replace(FENCED_CODE_BLOCK, (block) =>
		block.replace(/^```[^\n]*\n?/, "").replace(/```$/, ""),
	)
	result = result
		.replace(IMAGE_MARKDOWN, "$1")
		.replace(LINK_MARKDOWN, "$1")
		.replace(HEADING_MARKDOWN, "")
		.replace(BLOCKQUOTE_MARKDOWN, "")
		.replace(HR_MARKDOWN, "")
		.replace(UNORDERED_LIST_MARKDOWN, "")
		.replace(ORDERED_LIST_MARKDOWN, "")
		.replace(STRIKETHROUGH_MARKDOWN, "$1")
		.replace(BOLD_MARKDOWN, (_, asteriskGroup, underscoreGroup) => asteriskGroup ?? underscoreGroup)
		.replace(ITALIC_MARKDOWN, (_, asteriskGroup, underscoreGroup) => asteriskGroup ?? underscoreGroup)
		.replace(INLINE_CODE_MARKDOWN, "$1")
		.replace(EXTRA_BLANK_LINES, "\n\n")
		.trim()

	return result
}
