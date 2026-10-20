const HAS_HTML_TAG = /<[a-z][^>]*>/i
const BR_TAG = /<br\s*\/?>/gi
const BLOCK_TAG = /<\/?(?:div|p|li|h[1-6]|blockquote|tr)(?:\s[^>]*)?>/gi
const ANY_HTML_TAG = /<[^>]+>/g

export const stripHtmlTags = (content: string): string =>
	content
		.replace(BR_TAG, "\n")
		.replace(BLOCK_TAG, "\n")
		.replace(ANY_HTML_TAG, "")

export const containsHtmlTags = (content: string): boolean => HAS_HTML_TAG.test(content)

export const sanitizePostContent = (content: string): { content: string; hadHtml: boolean } => {
	const hadHtml = containsHtmlTags(content)
	if (!hadHtml) {
		return { content, hadHtml: false }
	}

	return { content: stripHtmlTags(content), hadHtml: true }
}
