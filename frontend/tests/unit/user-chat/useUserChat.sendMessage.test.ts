// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { act, renderHook } from "@testing-library/react"
import { useUserChat } from "@/entities/user-chat/model/useUserChat"

// Мок WebSocket, который сразу становится OPEN и сохраняет последний экземпляр
class MockWebSocket {
	static OPEN = 1
	static CONNECTING = 0
	static CLOSED = 3

	static lastInstance: MockWebSocket | null = null

	readyState = MockWebSocket.CONNECTING
	send = vi.fn()
	close = vi.fn()
	onopen: (() => void) | null = null
	onmessage: ((event: { data: string }) => void) | null = null
	onerror: (() => void) | null = null
	onclose: (() => void) | null = null

	constructor() {
		MockWebSocket.lastInstance = this
		// onopen назначается после new WebSocket; ждём microtask хука (connecting).
		setTimeout(() => {
			this.readyState = MockWebSocket.OPEN
			this.onopen?.()
		}, 0)
	}
}

describe("useUserChat sendMessage validation (client-side, before hitting WS)", () => {
	beforeEach(() => {
		vi.stubGlobal("WebSocket", MockWebSocket as unknown as typeof WebSocket)
		MockWebSocket.lastInstance = null
	})

	afterEach(() => {
		vi.unstubAllGlobals()
	})

	const flushWsOpen = async () => {
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 0))
		})
	}

	const setup = () =>
		renderHook(() =>
			useUserChat({
				postId: "post-1",
				isAuth: true,
				currentUserId: "user-1",
			}),
		)

	it("rejects an empty message: sets EMPTY_MESSAGE_ERROR, does not call ws.send, returns false", async () => {
		const { result } = setup()
		// Статус сразу connected, но для надёжности можно дождаться первого рендера
		await act(async () => { })

		let sent: boolean = true
		act(() => {
			sent = result.current.sendMessage("   ")
		})

		expect(sent).toBe(false)
		expect(result.current.error).toBe("Message cannot be empty.")
		expect(MockWebSocket.lastInstance?.send).not.toHaveBeenCalled()
	})

	it("rejects a message over 1000 chars: sets MESSAGE_TOO_LONG_ERROR, does not call ws.send, returns false", 
		async () => {
			const { result } = setup()
			await act(async () => {})

			const tooLong = "a".repeat(1001)
			let sent: boolean = true
			act(() => {
				sent = result.current.sendMessage(tooLong)
			})

			expect(sent).toBe(false)
			expect(result.current.error).toBe("Message is too long (maximum 1000 characters).")
			expect(MockWebSocket.lastInstance?.send).not.toHaveBeenCalled()
		})

	it("accepts a valid message: clears error, sends over WS, returns true", async () => {
		const { result } = setup()
		await flushWsOpen()

		// Убедимся, что ошибка изначально null
		expect(result.current.error).toBeNull()

		let sent: boolean = false
		act(() => {
			sent = result.current.sendMessage("hello there")
		})

		expect(sent).toBe(true)
		expect(result.current.error).toBeNull()
		expect(MockWebSocket.lastInstance?.send).toHaveBeenCalledWith(
			JSON.stringify({ type: "message", message: "hello there" })
		)
	})
})