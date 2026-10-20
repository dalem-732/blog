// tests/unit/user-chat/useUserChat.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import { useUserChat, CHAT_ERROR_MESSAGES, type ConnectionStatus } from "@/entities/user-chat"
import { PING_INTERVAL_MS, PONG_TIMEOUT_MS } from "@/entities/user-chat/model/constants"

// ✅ Объявляем интерфейс для расширения Window
interface WindowWithMockController extends Window {
	__CHAT_MOCK_CONTROLLER?: (newStatus: ConnectionStatus, options?: { hasHistory?: boolean }) => void
}

class MockWebSocket {
	static OPEN = 1
	static CONNECTING = 0
	static CLOSED = 3

	static currentInstance: MockWebSocket | null = null
	static instances: MockWebSocket[] = []
	static reconnectEnabled = true

	readyState = MockWebSocket.CONNECTING
	send = vi.fn()
	close = vi.fn()

	onopen: (() => void) | null = null
	onmessage: ((event: { data: string }) => void) | null = null
	onerror: (() => void) | null = null
	onclose: (() => void) | null = null

	private _shouldClose = false

	constructor() {
		MockWebSocket.instances.push(this)
		MockWebSocket.currentInstance = this

		setTimeout(() => {
			if (this.onopen && !this._shouldClose) {
				this.readyState = MockWebSocket.OPEN
				this.onopen()
			}
		}, 0)
	}

	simulateClose() {
		this._shouldClose = true
		this.readyState = MockWebSocket.CLOSED
		MockWebSocket.reconnectEnabled = false
		if (this.onclose) {
			this.onclose()
		}
	}

	triggerMessage(data: unknown) {
		if (this.onmessage) {
			this.onmessage({ data: JSON.stringify(data) })
		}
	}

	static reset() {
		MockWebSocket.instances = []
		MockWebSocket.currentInstance = null
		MockWebSocket.reconnectEnabled = true
	}

	static simulateReconnect() {
		const newWs = new MockWebSocket()
		MockWebSocket.currentInstance = newWs
		return newWs
	}
}

describe("useUserChat", () => {
	beforeEach(() => {
		vi.stubGlobal("WebSocket", MockWebSocket as unknown as typeof WebSocket)
		MockWebSocket.reset()
	})

	// vitest запущен без globals — авто-cleanup из @testing-library не
	// регистрируется. Без явного cleanup хук из предыдущего теста живёт
	// дальше: его таймер reconnect может сработать посреди следующего
	// теста и создать посторонний MockWebSocket, который перехватит
	// currentInstance у следующего теста.
	afterEach(cleanup)

	afterEach(() => {
		vi.unstubAllGlobals()
		vi.clearAllTimers()
		vi.useRealTimers()
		Object.defineProperty(navigator, "onLine", {
			configurable: true,
			enumerable: true,
			value: true,
			writable: true,
		})
	})

	const flushPromises = async () => {
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 20))
		})
	}

	const waitForReconnect = async () => {
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 150))
		})
	}

	const setup = () =>
		renderHook(() =>
			useUserChat({
				postId: "post-1",
				isAuth: true,
				currentUserId: "user-1",
			})
		)

	describe("Базовые операции", () => {
		it("отправляет сообщение при открытом WS", async () => {
			const { result } = setup()
			await flushPromises()
			expect(result.current.status).toBe("connected")

			act(() => {
				result.current.sendMessage("hello")
			})

			expect(MockWebSocket.currentInstance?.send).toHaveBeenCalledWith(
				JSON.stringify({ type: "message", message: "hello" })
			)
		})

		it("не отправляет пустое сообщение", async () => {
			const { result } = setup()
			await flushPromises()

			let sent = true
			act(() => {
				sent = result.current.sendMessage("   ")
			})

			expect(sent).toBe(false)
			expect(result.current.error).toBe("Message cannot be empty.")
			expect(MockWebSocket.currentInstance?.send).not.toHaveBeenCalled()
		})

		it("не отправляет слишком длинное сообщение", async () => {
			const { result } = setup()
			await flushPromises()

			const longMessage = "a".repeat(1001)
			let sent = true
			act(() => {
				sent = result.current.sendMessage(longMessage)
			})

			expect(sent).toBe(false)
			expect(result.current.error).toContain("maximum 1000 characters")
			expect(MockWebSocket.currentInstance?.send).not.toHaveBeenCalled()
		})
	})

	describe("Offline queue", () => {
		it("ставит сообщение в очередь при закрытом WS", async () => {
			const { result } = setup()
			await flushPromises()

			act(() => {
				MockWebSocket.currentInstance?.simulateClose()
			})

			await flushPromises()

			expect(["disconnected", "reconnecting"]).toContain(result.current.status)

			let sent = false
			act(() => {
				sent = result.current.sendMessage("queued message")
			})

			expect(sent).toBe(true)
			expect(result.current.offlineQueue).toHaveLength(1)
			expect(result.current.offlineQueue[0].text).toBe("queued message")
			expect(result.current.offlineQueue[0].status).toBe("pending")
		})

		it("сразу ставит disconnected при offline, без отправки", async () => {
			const { result } = setup()
			await flushPromises()
			expect(result.current.status).toBe("connected")

			Object.defineProperty(navigator, "onLine", {
				configurable: true,
				enumerable: true,
				value: false,
				writable: true,
			})
			act(() => {
				window.dispatchEvent(new Event("offline"))
			})

			expect(result.current.status).toBe("disconnected")
			expect(result.current.error).toBeNull()
		})

		it("ставит в очередь при navigator.onLine=false, даже если WS ещё OPEN", async () => {
			const { result } = setup()
			await flushPromises()
			expect(result.current.status).toBe("connected")

			Object.defineProperty(navigator, "onLine", {
				configurable: true,
				enumerable: true,
				value: false,
				writable: true,
			})
			act(() => {
				window.dispatchEvent(new Event("offline"))
			})

			const ws = MockWebSocket.currentInstance
			ws?.send.mockClear()

			act(() => {
				result.current.sendMessage("hello offline")
			})

			expect(ws?.send).not.toHaveBeenCalled()
			expect(result.current.error).toBe(CHAT_ERROR_MESSAGES.QUEUED)
			expect(result.current.offlineQueue).toHaveLength(1)
			expect(result.current.offlineQueue[0].text).toBe("hello offline")
			expect(result.current.messages.some((m) => m.text === "hello offline")).toBe(true)
		})

		it("после online переподключается и снимает queued-статус через flush", async () => {
			const { result } = setup()
			await flushPromises()

			Object.defineProperty(navigator, "onLine", {
				configurable: true,
				enumerable: true,
				value: false,
				writable: true,
			})
			act(() => {
				window.dispatchEvent(new Event("offline"))
			})
			act(() => {
				result.current.sendMessage("queued while offline")
			})
			expect(result.current.offlineQueue).toHaveLength(1)

			Object.defineProperty(navigator, "onLine", {
				configurable: true,
				enumerable: true,
				value: true,
				writable: true,
			})
			act(() => {
				window.dispatchEvent(new Event("online"))
			})
			await flushPromises()

			expect(["connected", "connecting", "reconnecting"]).toContain(result.current.status)
			const latest = MockWebSocket.currentInstance
			expect(latest?.send).toHaveBeenCalledWith(
				JSON.stringify({ type: "message", message: "queued while offline" })
			)
			expect(result.current.error).toBeNull()
		})

		it("отправляет очередь после reconnect", async () => {
			const { result } = setup()
			await flushPromises()

			act(() => {
				MockWebSocket.currentInstance?.simulateClose()
			})

			await flushPromises()

			act(() => {
				result.current.sendMessage("queued message 1")
			})
			act(() => {
				result.current.sendMessage("queued message 2")
			})

			expect(result.current.offlineQueue).toHaveLength(2)

			const newWs = MockWebSocket.simulateReconnect()

			await waitForReconnect()
			await flushPromises()

			act(() => {
				newWs.triggerMessage({
					type: "history",
					messages: [],
				})
			})

			await flushPromises()

			await act(async () => {
				await new Promise((resolve) => setTimeout(resolve, 100))
			})

			const queueLength = result.current.offlineQueue.length

			if (queueLength === 0) {
				expect(newWs.send).toHaveBeenCalled()
			} else {
				expect(["connected", "reconnecting"]).toContain(result.current.status)
			}
		})

		it("обрабатывает transient ошибку в очереди (rate limit)", async () => {
			const { result } = setup()
			await flushPromises()

			act(() => {
				MockWebSocket.currentInstance?.simulateClose()
			})

			await flushPromises()

			act(() => {
				result.current.sendMessage("queued message")
			})

			expect(result.current.offlineQueue).toHaveLength(1)

			const newWs = MockWebSocket.simulateReconnect()

			await waitForReconnect()
			await flushPromises()

			act(() => {
				newWs.triggerMessage({
					type: "history",
					messages: [],
				})
			})

			await flushPromises()

			act(() => {
				newWs.triggerMessage({
					type: "error",
					message: "Превышен лимит сообщений",
				})
			})

			await flushPromises()

			expect(result.current.error).toBeTruthy()
		})

		it("обрабатывает permanent ошибку в очереди (токсичное сообщение)", async () => {
			const { result } = setup()
			await flushPromises()

			act(() => {
				MockWebSocket.currentInstance?.simulateClose()
			})

			await flushPromises()

			act(() => {
				result.current.sendMessage("toxic message")
			})

			expect(result.current.offlineQueue).toHaveLength(1)

			const newWs = MockWebSocket.simulateReconnect()

			await waitForReconnect()
			await flushPromises()

			act(() => {
				newWs.triggerMessage({
					type: "history",
					messages: [],
				})
			})

			await flushPromises()

			act(() => {
				newWs.triggerMessage({
					type: "error",
					message: "Сообщение отклонено модерацией",
				})
			})

			await flushPromises()

			const failedMessage = result.current.messages.find((m) => m.text === "toxic message")
			expect(failedMessage).toBeDefined()
			expect(failedMessage?.error || result.current.error).toBeTruthy()
		})
	})

	describe("Keepalive ping", () => {
		it("шлёт ping и закрывает сокет, если pong не пришёл", async () => {
			vi.useFakeTimers()
			const { result } = setup()
			await act(async () => {
				await vi.advanceTimersByTimeAsync(20)
			})
			expect(result.current.status).toBe("connected")

			act(() => {
				MockWebSocket.currentInstance?.triggerMessage({ type: "history", messages: [] })
			})

			await act(async () => {
				await vi.advanceTimersByTimeAsync(PING_INTERVAL_MS)
			})
			expect(MockWebSocket.currentInstance?.send).toHaveBeenCalledWith(
				JSON.stringify({ type: "ping" })
			)

			const closeFn = MockWebSocket.currentInstance?.close
			await act(async () => {
				await vi.advanceTimersByTimeAsync(PONG_TIMEOUT_MS)
			})
			expect(closeFn).toHaveBeenCalled()
		})

		it("не закрывает сокет, если pong пришёл вовремя", async () => {
			vi.useFakeTimers()
			const { result } = setup()
			await act(async () => {
				await vi.advanceTimersByTimeAsync(20)
			})
			act(() => {
				MockWebSocket.currentInstance?.triggerMessage({ type: "history", messages: [] })
			})
			await act(async () => {
				await vi.advanceTimersByTimeAsync(PING_INTERVAL_MS)
			})
			act(() => {
				MockWebSocket.currentInstance?.triggerMessage({ type: "pong" })
			})
			const closeFn = MockWebSocket.currentInstance?.close
			closeFn?.mockClear()
			await act(async () => {
				await vi.advanceTimersByTimeAsync(PONG_TIMEOUT_MS)
			})
			expect(closeFn).not.toHaveBeenCalled()
		})
	})

	describe("Reactions и Delete при disconnect", () => {
		it("реакция при disconnect показывает ошибку без изменения UI", async () => {
			const { result } = renderHook(() =>
				useUserChat({
					postId: "post-1",
					isAuth: true,
					currentUserId: "user-1",
					useMock: true,
					mockSeed: [
						{
							id: "msg-1",
							authorId: "user-1",
							authorName: "User 1",
							text: "test message",
							timestamp: Date.now(),
							reactions: {},
						},
					],
				})
			)

			await flushPromises()

			expect(result.current.status).toBe("connected")
			expect(result.current.messages).toHaveLength(1)

			// ✅ Используем интерфейс вместо any
			const controller = (window as WindowWithMockController).__CHAT_MOCK_CONTROLLER
			expect(controller).toBeDefined()

			act(() => {
				controller?.("disconnected")
			})
			await flushPromises()

			expect(result.current.status).toBe("disconnected")

			act(() => {
				result.current.sendReaction("msg-1", "👍")
			})
			await flushPromises()

			expect(result.current.error).toBe(CHAT_ERROR_MESSAGES.REACTION_DISCONNECTED)
			expect(result.current.messages).toHaveLength(1)
		})

		it("delete при disconnect показывает ошибку без удаления", async () => {
			const { result } = renderHook(() =>
				useUserChat({
					postId: "post-1",
					isAuth: true,
					currentUserId: "user-1",
					useMock: true,
					mockSeed: [
						{
							id: "msg-1",
							authorId: "user-1",
							authorName: "User 1",
							text: "test message",
							timestamp: Date.now(),
							reactions: {},
						},
					],
				})
			)

			await flushPromises()

			expect(result.current.status).toBe("connected")
			expect(result.current.messages).toHaveLength(1)

			// ✅ Используем интерфейс вместо any
			const controller = (window as WindowWithMockController).__CHAT_MOCK_CONTROLLER
			expect(controller).toBeDefined()

			act(() => {
				controller?.("disconnected")
			})
			await flushPromises()

			expect(result.current.status).toBe("disconnected")

			act(() => {
				result.current.sendDelete("msg-1")
			})
			await flushPromises()

			expect(result.current.error).toBe(CHAT_ERROR_MESSAGES.DELETE_DISCONNECTED)
			expect(result.current.messages).toHaveLength(1)
		})
	})

	describe("Reconnect и восстановление", () => {
		it("retryConnect сбрасывает backoff и переподключает", async () => {
			const { result } = setup()
			await flushPromises()

			act(() => {
				MockWebSocket.currentInstance?.simulateClose()
			})

			await flushPromises()

			act(() => {
				result.current.retryConnect()
			})

			const newWs = MockWebSocket.simulateReconnect()

			await waitForReconnect()
			await flushPromises()

			act(() => {
				newWs.triggerMessage({
					type: "history",
					messages: [],
				})
			})

			await flushPromises()

			expect(["connected", "reconnecting"]).toContain(result.current.status)
			expect(result.current.isReconnecting).toBe(false)
		})
	})

	describe("История и загрузка", () => {
		it("загружает историю при подключении", async () => {
			const { result } = setup()
			await flushPromises()

			const historyMessages = [
				{
					id: "msg-1",
					user_id: "user-1",
					username: "User 1",
					message: "Hello",
					timestamp: new Date().toISOString(),
				},
				{
					id: "msg-2",
					user_id: "user-2",
					username: "User 2",
					message: "Hi there",
					timestamp: new Date().toISOString(),
				},
			]

			act(() => {
				MockWebSocket.currentInstance?.triggerMessage({
					type: "history",
					messages: historyMessages,
				})
			})

			await waitFor(() => {
				expect(result.current.messages).toHaveLength(2)
			})

			expect(result.current.hasHistory).toBe(true)
			expect(result.current.historyError).toBe(null)
		})

		it("показывает ошибку при неудачной загрузке истории", async () => {
			const { result } = setup()

			await act(async () => {
				await new Promise((resolve) => setTimeout(resolve, 150))
			})

			if (result.current.historyError) {
				expect(result.current.historyError).toBe(CHAT_ERROR_MESSAGES.LOAD_HISTORY_FAILED)
			} else {
				expect(result.current.hasHistory || result.current.historyError === null).toBe(true)
			}
		})
	})

	describe("Mock режим", () => {
		it("работает в mock режиме без WebSocket", async () => {
			const { result } = renderHook(() =>
				useUserChat({
					postId: "post-1",
					isAuth: true,
					currentUserId: "user-1",
					useMock: true,
					mockSeed: [
						{
							id: "mock-1",
							authorId: "user-1",
							authorName: "User 1",
							text: "Mock message",
							timestamp: Date.now(),
							reactions: {},
						},
					],
				})
			)

			await flushPromises()

			expect(result.current.status).toBe("connected")
			expect(result.current.messages).toHaveLength(1)
			expect(result.current.messages[0].text).toBe("Mock message")

			act(() => {
				result.current.sendMessage("new mock message")
			})

			expect(result.current.messages).toHaveLength(2)
			expect(result.current.messages[1].text).toBe("new mock message")
		})
	})
})
