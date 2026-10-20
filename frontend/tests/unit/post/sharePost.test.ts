// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { buildPostShareUrl, sharePost } from "@/features/share-post/lib/sharePost"

const { showToastMock } = vi.hoisted(() => ({
	showToastMock: vi.fn(),
}))

vi.mock("@/shared/toast", () => ({
	showToast: showToastMock,
}))

const post = { id: "post-123", title: "My published post" }

describe("buildPostShareUrl", () => {
	it("builds an absolute URL from window.location.origin", () => {
		expect(buildPostShareUrl("abc")).toBe(`${window.location.origin}/posts/abc`)
	})
})

describe("sharePost", () => {
	const originalShare = navigator.share
	const originalClipboard = navigator.clipboard

	beforeEach(() => {
		showToastMock.mockReset()
	})

	afterEach(() => {
		Object.defineProperty(navigator, "share", { value: originalShare, configurable: true })
		Object.defineProperty(navigator, "clipboard", { value: originalClipboard, configurable: true })
	})

	it("uses navigator.share with title and url when available", async () => {
		const shareMock = vi.fn().mockResolvedValue(undefined)
		Object.defineProperty(navigator, "share", { value: shareMock, configurable: true })

		await sharePost(post)

		expect(shareMock).toHaveBeenCalledWith({
			title: post.title,
			url: `${window.location.origin}/posts/${post.id}`,
		})
		expect(showToastMock).not.toHaveBeenCalled()
	})

	it("silently does nothing if the user dismisses the system share sheet (AbortError)", async () => {
		const abortError = new DOMException("Share canceled", "AbortError")
		const shareMock = vi.fn().mockRejectedValue(abortError)
		Object.defineProperty(navigator, "share", { value: shareMock, configurable: true })

		await sharePost(post)

		expect(showToastMock).not.toHaveBeenCalled()
	})

	it("shows an error toast if navigator.share fails for a reason other than user cancellation", async () => {
		const shareMock = vi.fn().mockRejectedValue(new Error("share failed"))
		Object.defineProperty(navigator, "share", { value: shareMock, configurable: true })

		await sharePost(post)

		expect(showToastMock).toHaveBeenCalledWith("Couldn't share this post")
	})

	it("falls back to clipboard and shows a success toast when navigator.share is unavailable", async () => {
		Object.defineProperty(navigator, "share", { value: undefined, configurable: true })
		const writeTextMock = vi.fn().mockResolvedValue(undefined)
		Object.defineProperty(navigator, "clipboard", { value: { writeText: writeTextMock }, configurable: true })

		await sharePost(post)

		expect(writeTextMock).toHaveBeenCalledWith(`${window.location.origin}/posts/${post.id}`)
		expect(showToastMock).toHaveBeenCalledWith("Link copied to clipboard")
	})

	it("shows an error toast when the clipboard fallback fails", async () => {
		Object.defineProperty(navigator, "share", { value: undefined, configurable: true })
		const writeTextMock = vi.fn().mockRejectedValue(new Error("denied"))
		Object.defineProperty(navigator, "clipboard", { value: { writeText: writeTextMock }, configurable: true })

		await sharePost(post)

		expect(showToastMock).toHaveBeenCalledWith("Couldn't copy the link")
	})
})