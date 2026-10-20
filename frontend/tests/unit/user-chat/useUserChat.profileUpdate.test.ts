// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { act, renderHook } from "@testing-library/react"
import { useUserChat } from "@/entities/user-chat/model/useUserChat"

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
		setTimeout(() => {
			this.readyState = MockWebSocket.OPEN
			this.onopen?.()
		}, 0)
	}
}

const backendMessage = (overrides: Partial<Record<string, unknown>> = {}) => ({
	id: "msg-1",
	user_id: "user-1",
	username: "OldName",
	avatar: "old-avatar.png",
	message: "hello",
	timestamp: "2026-01-01T00:00:00.000Z",
	reactions: {},
	...overrides,
})

describe("useUserChat — profile updates", () => {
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

	const pushHistory = async (messages: Record<string, unknown>[]) => {
		await act(async () => {
			MockWebSocket.lastInstance?.onmessage?.({
				data: JSON.stringify({ type: "history", messages }),
			})
		})
	}

	it("patches authorName/authorAvatar for all matching messages on a profile_updated WS event", async () => {
		const { result } = renderHook(() =>
			useUserChat({
				postId: "post-1",
				isAuth: true,
				currentUserId: "user-2", // получатель — другой участник (Сценарий B)
			}),
		)

		await flushWsOpen()
		await pushHistory([
			backendMessage({ id: "1" }),
			backendMessage({ id: "2" }),
			backendMessage({ id: "3", user_id: "user-2", username: "Someone Else" }),
		])

		expect(result.current.messages).toHaveLength(3)

		await act(async () => {
			MockWebSocket.lastInstance?.onmessage?.({
				data: JSON.stringify({
					type: "profile_updated",
					user_id: "user-1",
					username: "NewName",
					avatar: "new-avatar.png",
				}),
			})
		})

		expect(result.current.messages[0]).toMatchObject({ authorName: "NewName", authorAvatar: "new-avatar.png" })
		expect(result.current.messages[1]).toMatchObject({ authorName: "NewName", authorAvatar: "new-avatar.png" })
		// сообщение другого пользователя не затронуто
		expect(result.current.messages[2]).toMatchObject({ authorName: "Someone Else" })
	})

	it("optimistically patches own messages when currentUsername/currentUserAvatar change (Сценарий A)", async () => {
		const { result, rerender } = renderHook(
			(props: { username: string; avatar: string }) =>
				useUserChat({
					postId: "post-1",
					isAuth: true,
					currentUserId: "user-1",
					currentUsername: props.username,
					currentUserAvatar: props.avatar,
				}),
			{ initialProps: { username: "OldName", avatar: "old-avatar.png" } },
		)

		await flushWsOpen()
		await pushHistory([backendMessage({ id: "1", user_id: "user-1", username: "OldName" })])

		expect(result.current.messages[0]).toMatchObject({ authorName: "OldName" })

		rerender({ username: "NewName", avatar: "new-avatar.png" })

		await act(async () => {})

		expect(result.current.messages[0]).toMatchObject({ authorName: "NewName", authorAvatar: "new-avatar.png" })
	})

	it("does not patch anything on mount even if currentUsername is already set (no false positive on first render)", async () => {
		const { result } = renderHook(() =>
			useUserChat({
				postId: "post-1",
				isAuth: true,
				currentUserId: "user-1",
				currentUsername: "SomeName",
				currentUserAvatar: "some-avatar.png",
			}),
		)

		await flushWsOpen()
		await pushHistory([backendMessage({ id: "1", user_id: "user-1", username: "SomeName", avatar: "some-avatar.png" })])

		expect(result.current.messages[0]).toMatchObject({ authorName: "SomeName", authorAvatar: "some-avatar.png" })
		expect(MockWebSocket.lastInstance?.send).not.toHaveBeenCalled()
	})

	it("does not patch anything in mock mode", async () => {
		const { result, rerender } = renderHook(
			(props: { username: string }) =>
				useUserChat({
					postId: "post-1",
					isAuth: true,
					currentUserId: "user-self",
					currentUsername: props.username,
					useMock: true,
					mockSeed: [
						{
							id: "mock-1",
							authorId: "user-self",
							authorName: "You",
							text: "hi",
							timestamp: Date.now(),
							reactions: {},
						},
					],
				}),
			{ initialProps: { username: "OldName" } },
		)

		rerender({ username: "NewName" })
		await act(async () => {})

		// в моке имя всегда "You" и никак не патчится живым профилем
		expect(result.current.messages[0].authorName).toBe("You")
	})

	it("overlays own username/avatar onto history on remount (возврат на пост без перезагрузки)", async () => {
		const renderChat = (username: string, avatar: string) =>
			renderHook(() =>
				useUserChat({
					postId: "post-1",
					isAuth: true,
					currentUserId: "user-1",
					currentUsername: username,
					currentUserAvatar: avatar,
				}),
			)

		// Первая "посадка" на пост — профиль ещё старый, отправляем сообщение
		const first = renderChat("OldName", "old-avatar.png")
		await flushWsOpen()
		await pushHistory([backendMessage({ id: "1", user_id: "user-1", username: "OldName", avatar: "old-avatar.png" })])
		expect(first.result.current.messages[0]).toMatchObject({ authorName: "OldName" })

		// Уходим со страницы (LiveChat размонтируется)
		first.unmount()

		// ... пользователь меняет профиль на /profile, снепшот в Redis на бэке ещё не обновлён ...

		// Возвращаемся на пост — LiveChat монтируется заново с уже новым профилем из Redux
		MockWebSocket.lastInstance = null
		const second = renderChat("NewName", "new-avatar.png")
		await flushWsOpen()
		// Бэк всё ещё отдаёт старый снепшот (Redis не обновлён)
		await pushHistory([backendMessage({ id: "1", user_id: "user-1", username: "OldName", avatar: "old-avatar.png" })])

		expect(second.result.current.messages[0]).toMatchObject({
			authorName: "NewName",
			authorAvatar: "new-avatar.png",
		})
	})
})

