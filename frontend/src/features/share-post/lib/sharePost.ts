import { showToast } from "@/shared/toast"

export interface SharePostInput {
	id: string
	title: string
}

export function buildPostShareUrl(postId: string): string {
	return `${window.location.origin}/posts/${postId}`
}

/**
 * Copies text to the clipboard using the legacy document.execCommand API.
 * Unlike navigator.clipboard, this works in insecure contexts (plain HTTP,
 * non-localhost IPs) — needed for our current HTTP test deployment, where
 * navigator.clipboard and navigator.share are both unavailable because the
 * Clipboard/Web Share APIs are gated behind a secure context by the browser.
 */
function copyViaExecCommand(text: string): boolean {
	if (typeof document === "undefined") {
		return false
	}

	const textarea = document.createElement("textarea")
	textarea.value = text
	textarea.setAttribute("readonly", "")
	textarea.style.position = "fixed"
	textarea.style.top = "0"
	textarea.style.left = "0"
	textarea.style.opacity = "0"
	document.body.appendChild(textarea)
	textarea.focus()
	textarea.select()

	let success = false
	try {
		success = document.execCommand("copy")
	} catch {
		success = false
	}

	document.body.removeChild(textarea)
	return success
}

/**
 * Shares a published post's link.
 * - If the Web Share API is available, opens the system share sheet.
 * - Otherwise, falls back to the Clipboard API.
 * - If the Clipboard API is unavailable (e.g. insecure/non-HTTPS context),
 *   falls back further to the legacy execCommand copy method.
 * A toast reports success/failure in all cases. Errors never throw —
 * this is called directly from a click handler and must not break the page.
 */
export async function sharePost(post: SharePostInput): Promise<void> {
	const url = buildPostShareUrl(post.id)

	if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
		try {
			await navigator.share({ title: post.title, url })
		} catch (error) {
			// navigator.share() реджектится DOMException при отмене системного
			// share-шита. DOMException НЕ наследуется от Error (ни в браузерах,
			// ни в jsdom), поэтому проверяем .name напрямую, без instanceof Error.
			const errorName = error && typeof error === "object" && "name" in error
				? (error as { name?: unknown }).name
				: undefined
			if (errorName === "AbortError") {
				return
			}
			showToast("Couldn't share this post")
		}
		return
	}

	if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
		try {
			await navigator.clipboard.writeText(url)
			showToast("Link copied to clipboard")
		} catch {
			showToast("Couldn't copy the link")
		}
		return
	}

	// Clipboard API is unavailable — most likely an insecure context
	// (plain HTTP, non-localhost IP). Fall back to execCommand.
	const copied = copyViaExecCommand(url)
	showToast(copied ? "Link copied to clipboard" : "Couldn't copy the link")
}