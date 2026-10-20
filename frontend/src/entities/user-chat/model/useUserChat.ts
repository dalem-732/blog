// src/entities/user-chat/model/useUserChat.ts
/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useRef, useState, useCallback } from "react"
import type { ChatMessage, ConnectionStatus, QueuedMessage } from "./types"
import { applyReactionToggle } from "./toggleReaction"
import { parseChatEvent } from "./parseChatEvent"
import { mapChatWsError } from "./mapChatWsError"
import { removeMessageById } from "./removeMessageById"
import { patchAuthorInMessages } from "./patchAuthorInMessages"
import { isBrowserOnline } from "./browserOnline"
import {
	CHAT_ERROR_MESSAGES,
	CHAT_MESSAGE_MAX_LENGTH,
	RECONNECT_BASE_DELAY_MS,
	RECONNECT_MAX_DELAY_MS,
	HISTORY_TIMEOUT_MS,
	PING_INTERVAL_MS,
	PONG_TIMEOUT_MS,
	NETWORK_POLL_MS,
} from "./constants"

const getMockStorageKey = (postId: string) => `chat_mock_${postId}`

interface UseUserChatOptions {
	postId: string
	isAuth: boolean
	currentUserId?: string | null
	currentUsername?: string | null
	currentUserAvatar?: string | null
	useMock?: boolean
	mockSeed?: ChatMessage[]
	onError?: (error: Event) => void
}

export const EMPTY_MESSAGE_ERROR = "Message cannot be empty."
export const MESSAGE_TOO_LONG_ERROR = `Message is too long (maximum ${CHAT_MESSAGE_MAX_LENGTH} characters).`

const isTransientError = (message: string): boolean => {
	const lower = message.toLowerCase()
	return (
		lower.includes("rate limit")
		|| lower.includes("лимит")
		|| lower.includes("превышен")
		|| lower.includes("try again")
		|| lower.includes("попробуйте")
	)
}

type ChatMockController = (
	newStatus: ConnectionStatus,
	options?: { hasHistory?: boolean }
) => void

export const useUserChat = ({
	postId,
	isAuth,
	currentUserId,
	currentUsername,
	currentUserAvatar,
	useMock = false,
	mockSeed = [],
	onError,
}: UseUserChatOptions) => {
	const effectiveUserId = currentUserId ?? null
	const [messages, setMessages] = useState<ChatMessage[]>(() => {
		if (useMock) {
			const key = getMockStorageKey(postId)
			const stored = localStorage.getItem(key)
			if (stored) {
				try {
					const parsed = JSON.parse(stored) as ChatMessage[]
					if (Array.isArray(parsed) && parsed.length > 0) {
						return parsed
					}
				} catch {
					// ignore
				}
			}
			return [...mockSeed]
		}
		return []
	})
	const [status, setStatus] = useState<ConnectionStatus>(() => {
		if (useMock) return "connected"
		if (postId) return "connecting"
		return "disconnected"
	})
	const [isReconnecting, setIsReconnecting] = useState(false)
	const [hasHistory, setHasHistory] = useState(useMock)
	const [historyError, setHistoryError] = useState<string | null>(null)
	const [error, setError] = useState<string | null>(null)
	const [offlineQueue, setOfflineQueue] = useState<QueuedMessage[]>([])

	// === REF для актуальной очереди (синхронизируется с состоянием) ===
	const offlineQueueRef = useRef<QueuedMessage[]>([])
	useEffect(() => {
		offlineQueueRef.current = offlineQueue
	}, [offlineQueue])

	const wsRef = useRef<WebSocket | null>(null)
	const mockReadyStateRef = useRef<number>(WebSocket.OPEN)
	const reconnectAttemptRef = useRef(0)
	const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
	const historyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
	const pingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
	const pongTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
	const disposedRef = useRef(false)
	const hasHistoryRef = useRef(hasHistory)
	const browserOfflineRef = useRef(false)

	useEffect(() => {
		hasHistoryRef.current = hasHistory
	}, [hasHistory])

	const connectWebSocketRef = useRef<() => void>(() => {})
	const scheduleReconnectRef = useRef<() => void>(() => {})

	const getReadyState = useCallback((): number => {
		if (useMock) {
			return mockReadyStateRef.current
		}
		return wsRef.current?.readyState ?? WebSocket.CLOSED
	}, [useMock])

	const clearReconnectTimeout = useCallback(() => {
		if (reconnectTimeoutRef.current) {
			clearTimeout(reconnectTimeoutRef.current)
			reconnectTimeoutRef.current = null
		}
	}, [])

	const clearHistoryTimeout = useCallback(() => {
		if (historyTimeoutRef.current) {
			clearTimeout(historyTimeoutRef.current)
			historyTimeoutRef.current = null
		}
	}, [])

	const clearPingTimers = useCallback(() => {
		if (pingIntervalRef.current) {
			clearInterval(pingIntervalRef.current)
			pingIntervalRef.current = null
		}
		if (pongTimeoutRef.current) {
			clearTimeout(pongTimeoutRef.current)
			pongTimeoutRef.current = null
		}
	}, [])

	const closeSocket = useCallback(() => {
		clearPingTimers()
		const ws = wsRef.current
		if (!ws) return
		wsRef.current = null
		ws.onopen = null
		ws.onmessage = null
		ws.onerror = null
		ws.onclose = null
		if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
			ws.close()
		}
	}, [clearPingTimers])

	const clearError = useCallback(() => setError(null), [])

	// Актуальный снимок своего профиля поверх Redis-снепшотов (frontend#135).
	const ownProfileRef = useRef<{ username: string | null; avatar: string | null }>({
		username: currentUsername ?? null,
		avatar: currentUserAvatar ?? null,
	})

	useEffect(() => {
		ownProfileRef.current = { username: currentUsername ?? null, avatar: currentUserAvatar ?? null }
	}, [currentUsername, currentUserAvatar])

	const applyOwnProfileOverlay = useCallback(
		(msgs: ChatMessage[]): ChatMessage[] => {
			if (useMock || !effectiveUserId || !ownProfileRef.current.username) {
				return msgs
			}
			return patchAuthorInMessages(msgs, {
				userId: effectiveUserId,
				username: ownProfileRef.current.username,
				avatar: ownProfileRef.current.avatar ?? undefined,
			})
		},
		[useMock, effectiveUserId],
	)

	const applyOwnProfileOverlayRef = useRef(applyOwnProfileOverlay)
	useEffect(() => {
		applyOwnProfileOverlayRef.current = applyOwnProfileOverlay
	}, [applyOwnProfileOverlay])

	const persistMessages = useCallback(
		(newMessages: ChatMessage[]) => {
			if (useMock && postId) {
				const key = getMockStorageKey(postId)
				localStorage.setItem(key, JSON.stringify(newMessages))
				try {
					window.dispatchEvent(
						new StorageEvent("storage", {
							key,
							newValue: JSON.stringify(newMessages),
						})
					)
				} catch {
					/* ignore */
				}
			}
		},
		[useMock, postId]
	)

	// === Добавление/обновление сообщения в списке ===
	const appendMessage = useCallback(
		(message: ChatMessage) => {
			setMessages((prev) => {
				const index = prev.findIndex((m) => m.id === message.id)
				const updated = index >= 0 ? [...prev] : [...prev, message]
				if (index >= 0) {
					updated[index] = message
				}
				const next = applyOwnProfileOverlayRef.current(updated)
				persistMessages(next)
				return next
			})
		},
		[persistMessages]
	)

	const removeMessage = useCallback(
		(messageId: string) => {
			setMessages((prev) => {
				const updated = removeMessageById(prev, messageId)
				persistMessages(updated)
				return updated
			})
		},
		[persistMessages]
	)

	// === Управление очередью ===
	const addToQueue = useCallback((text: string) => {
		const msgId = `pending-${Date.now()}-${Math.random()}`
		const queued: QueuedMessage = { id: msgId, text, status: "pending" }
		setOfflineQueue((prev) => [...prev, queued])
		return msgId
	}, [])

	const removeFromQueue = useCallback((messageId: string) => {
		setOfflineQueue((prev) => prev.filter((msg) => msg.id !== messageId))
	}, [])

	const findQueuedMessageByContent = useCallback((text: string) => {
		return offlineQueueRef.current.find(
			(q) => q.text === text && q.status === "pending"
		)
	}, [])

	// === Отправка одного сообщения из очереди (синхронно) ===
	const sendQueuedMessage = useCallback((queued: QueuedMessage) => {
		if (!isBrowserOnline()) {
			return false
		}
		const ws = wsRef.current
		if (!ws || ws.readyState !== WebSocket.OPEN) {
			return false
		}
		try {
			ws.send(JSON.stringify({ type: "message", message: queued.text }))
			return true
		} catch {
			return false
		}
	}, [])

	// === Flush очереди (отправляет все pending сообщения) ===
	const flushQueue = useCallback(() => {
		const queue = offlineQueueRef.current
		if (queue.length === 0) return

		if (useMock) {
			const queueCopy = [...queue]
			setOfflineQueue([])
			setMessages((prev) =>
				prev.map((msg) => {
					const queued = queueCopy.find((q) => q.id === msg.id)
					if (queued) {
						return { ...msg, status: "sent", error: undefined }
					}
					return msg
				})
			)
			return
		}

		let sentAny = false
		for (const queued of queue) {
			if (queued.status === "pending") {
				const sent = sendQueuedMessage(queued)
				if (sent) sentAny = true
			}
		}
		if (sentAny) {
			// не удаляем из очереди до получения подтверждения
		}
	}, [useMock, sendQueuedMessage])

	const applyBrowserOffline = useCallback(() => {
		if (useMock || disposedRef.current) return
		browserOfflineRef.current = true
		clearReconnectTimeout()
		closeSocket()
		setIsReconnecting(false)
		setStatus("disconnected")
		if (!hasHistoryRef.current) {
			setHistoryError(CHAT_ERROR_MESSAGES.LOAD_HISTORY_FAILED)
		}
	}, [useMock, clearReconnectTimeout, closeSocket])

	const applyBrowserOnline = useCallback(() => {
		if (useMock || disposedRef.current) return
		browserOfflineRef.current = false
		setError(null)
		setHistoryError(null)
		reconnectAttemptRef.current = 0
		clearReconnectTimeout()
		if (getReadyState() === WebSocket.OPEN) {
			setStatus("connected")
			setIsReconnecting(false)
			flushQueue()
			return
		}
		connectWebSocketRef.current()
	}, [useMock, clearReconnectTimeout, getReadyState, flushQueue])

	// === Обработка ошибки сообщения (из WebSocket error) ===
	const handleMessageError = useCallback((rawMessage: string, queuedMessageId?: string) => {
		const mappedError = mapChatWsError(rawMessage)
		const isTransient = isTransientError(mappedError)

		if (queuedMessageId) {
			if (isTransient) {
				setOfflineQueue((prev) =>
					prev.map((msg) =>
						msg.id === queuedMessageId
							? { ...msg, retryCount: (msg.retryCount || 0) + 1 }
							: msg
					)
				)
			} else {
				setOfflineQueue((prev) => prev.filter((msg) => msg.id !== queuedMessageId))
				setMessages((prev) =>
					prev.map((msg) =>
						msg.id === queuedMessageId
							? { ...msg, status: "failed", error: mappedError }
							: msg
					)
				)
				setError(mappedError)
			}
		} else {
			setError(mappedError)
		}
	}, [])

	// === Отправка нового сообщения ===
	const sendMessage = useCallback(
		(text: string): boolean => {
			const trimmed = text.trim()

			if (!isAuth) {
				setError(CHAT_ERROR_MESSAGES.SEND_DISCONNECTED)
				return false
			}

			if (!trimmed) {
				setError(EMPTY_MESSAGE_ERROR)
				return false
			}

			if (trimmed.length > CHAT_MESSAGE_MAX_LENGTH) {
				setError(MESSAGE_TOO_LONG_ERROR)
				return false
			}

			const socketOpen = getReadyState() === WebSocket.OPEN
			if (!isBrowserOnline()) {
				applyBrowserOffline()
			}
			const canSendLive = isBrowserOnline() && socketOpen

			if (canSendLive && !useMock) {
				try {
					(wsRef.current as WebSocket).send(JSON.stringify({ type: "message", message: trimmed }))
					clearError()
					return true
				} catch {
					// fall through to queue
				}
			}

			const msgId = addToQueue(trimmed)

			appendMessage({
				id: msgId,
				authorId: currentUserId || "unknown",
				authorName: "You",
				authorAvatar: mockSeed[1]?.authorAvatar,
				text: trimmed,
				timestamp: Date.now(),
				reactions: {},
				status: "pending",
			})

			setError(CHAT_ERROR_MESSAGES.QUEUED)

			if (useMock && canSendLive && status === "connected") {
				flushQueue()
			}

			return true
		},
		[
			isAuth,
			currentUserId,
			mockSeed,
			appendMessage,
			clearError,
			useMock,
			getReadyState,
			status,
			addToQueue,
			flushQueue,
			applyBrowserOffline,
		]
	)

	// === Реакции ===
	const sendReaction = useCallback(
		(messageId: string, emoji: string) => {
			if (!currentUserId) return
			if (useMock) {
				if (status !== "connected") {
					setError(CHAT_ERROR_MESSAGES.REACTION_DISCONNECTED)
					return
				}
				setMessages((prev) => applyReactionToggle(prev, messageId, currentUserId, emoji))
				return
			}
			if (!isAuth) {
				setError(CHAT_ERROR_MESSAGES.REACTION_DISCONNECTED)
				return
			}
			if (getReadyState() === WebSocket.OPEN && isBrowserOnline()) {
				(wsRef.current as WebSocket).send(
					JSON.stringify({
						type: "reaction",
						message_id: messageId,
						reaction: emoji,
					})
				)
			} else {
				setError(CHAT_ERROR_MESSAGES.REACTION_DISCONNECTED)
			}
		},
		[currentUserId, isAuth, useMock, status, getReadyState]
	)

	// === Удаление ===
	const sendDelete = useCallback(
		(messageId: string) => {
			if (useMock) {
				if (status !== "connected") {
					setError(CHAT_ERROR_MESSAGES.DELETE_DISCONNECTED)
					return
				}
				removeMessage(messageId)
				return
			}
			if (!isAuth) {
				setError(CHAT_ERROR_MESSAGES.DELETE_DISCONNECTED)
				return
			}
			if (getReadyState() === WebSocket.OPEN && isBrowserOnline()) {
				(wsRef.current as WebSocket).send(
					JSON.stringify({
						type: "delete",
						message_id: messageId,
					})
				)
			} else {
				setError(CHAT_ERROR_MESSAGES.DELETE_DISCONNECTED)
			}
		},
		[isAuth, removeMessage, useMock, status, getReadyState]
	)

	// === Переподключение ===
	const scheduleReconnect = useCallback(() => {
		if (disposedRef.current || useMock) return

		if (!isBrowserOnline()) {
			setIsReconnecting(false)
			setStatus("disconnected")
			return
		}

		// Всегда показываем reconnecting, даже если таймер уже запланирован
		// (иначе повторный onclose при живом таймере оставляет UI в "connected").
		setIsReconnecting(true)
		setStatus("reconnecting")

		if (reconnectTimeoutRef.current) return

		const delay = Math.min(
			RECONNECT_BASE_DELAY_MS * Math.pow(2, reconnectAttemptRef.current),
			RECONNECT_MAX_DELAY_MS
		)
		reconnectAttemptRef.current += 1

		reconnectTimeoutRef.current = setTimeout(() => {
			reconnectTimeoutRef.current = null
			setIsReconnecting(false)
			if (!isBrowserOnline()) {
				setStatus("disconnected")
				return
			}
			if (getReadyState() === WebSocket.OPEN) {
				setStatus("connected")
				return
			}
			connectWebSocketRef.current()
		}, delay)
	}, [useMock, getReadyState])

	const retryConnect = useCallback(() => {
		if (disposedRef.current || useMock) return
		if (!isBrowserOnline()) {
			setIsReconnecting(false)
			setStatus("disconnected")
			return
		}
		clearReconnectTimeout()
		reconnectAttemptRef.current = 0
		setIsReconnecting(false)
		setHistoryError(null)
		setError(null)
		if (getReadyState() === WebSocket.OPEN) {
			setStatus("connected")
			return
		}
		connectWebSocketRef.current()
	}, [clearReconnectTimeout, useMock, getReadyState])

	// Оптимистичный патч своих сообщений при смене профиля (чат уже открыт).
	const prevOwnProfileForDiffRef = useRef<{ username: string | null; avatar: string | null } | null>(null)

	useEffect(() => {
		if (useMock || !effectiveUserId) {
			return
		}

		const next = { username: currentUsername ?? null, avatar: currentUserAvatar ?? null }
		const prev = prevOwnProfileForDiffRef.current

		if (prev && (prev.username !== next.username || prev.avatar !== next.avatar)) {
			setMessages((msgs) =>
				patchAuthorInMessages(msgs, {
					userId: effectiveUserId,
					username: next.username ?? "",
					avatar: next.avatar ?? undefined,
				}),
			)
		}

		prevOwnProfileForDiffRef.current = next
	}, [currentUsername, currentUserAvatar, effectiveUserId, useMock])

	// === Подключение WebSocket ===
	const connectWebSocket = useCallback(() => {
		if (useMock || disposedRef.current) return
		if (!isBrowserOnline()) {
			setIsReconnecting(false)
			setStatus("disconnected")
			if (!hasHistoryRef.current) {
				setHistoryError(CHAT_ERROR_MESSAGES.LOAD_HISTORY_FAILED)
			}
			return
		}
		if (getReadyState() === WebSocket.OPEN) {
			setStatus("connected")
			setIsReconnecting(false)
			return
		}

		closeSocket()

		// Никакого ?token= в URL — браузер сам приложит HttpOnly cookie
		// к handshake-запросу (backend#54). Гость без валидной cookie
		// подключается read-only.
		const wsBaseUrl = (import.meta.env.VITE_WS_BASE_URL || "ws://localhost:8000").replace(/\/$/, "")
		const wsUrl = `${wsBaseUrl}/posts/${postId}/chat`
		const ws = new WebSocket(wsUrl)
		wsRef.current = ws
		setStatus("connecting")
		setHistoryError(null)
		clearHistoryTimeout()

		historyTimeoutRef.current = setTimeout(() => {
			if (wsRef.current === ws && !hasHistory) {
				setHistoryError(CHAT_ERROR_MESSAGES.LOAD_HISTORY_FAILED)
				setStatus("disconnected")
			}
		}, HISTORY_TIMEOUT_MS)

		ws.onopen = () => {
			if (wsRef.current !== ws || disposedRef.current) return
			setStatus("connected")
			setIsReconnecting(false)
			reconnectAttemptRef.current = 0
			clearReconnectTimeout()
			setHistoryError(null)
			setError(null)
			flushQueue()

			clearPingTimers()
			pingIntervalRef.current = setInterval(() => {
				const socket = wsRef.current
				if (socket !== ws || socket.readyState !== WebSocket.OPEN) return
				if (!isBrowserOnline()) return
				try {
					socket.send(JSON.stringify({ type: "ping" }))
				} catch {
					closeSocket()
					scheduleReconnectRef.current()
					return
				}
				if (pongTimeoutRef.current) {
					clearTimeout(pongTimeoutRef.current)
				}
				pongTimeoutRef.current = setTimeout(() => {
					if (wsRef.current !== ws) return
					closeSocket()
					scheduleReconnectRef.current()
				}, PONG_TIMEOUT_MS)
			}, PING_INTERVAL_MS)
		}

		ws.onmessage = (event) => {
			if (wsRef.current !== ws || disposedRef.current) return
			try {
				const data = JSON.parse(event.data) as unknown
				const chatEvent = parseChatEvent(data)

				switch (chatEvent.type) {
					case "history": {
						const serverMessages = chatEvent.messages
						setMessages((prevMessages) => {
							const pendingLocal = prevMessages.filter(
								(m) => m.id.startsWith("pending-") || m.status === "pending"
							)
							const serverMap = new Map(serverMessages.map((m) => [m.id, m]))
							const merged = [...serverMessages]
							for (const pending of pendingLocal) {
								if (serverMap.has(pending.id)) {
									const queuedItem = offlineQueueRef.current.find((q) => q.id === pending.id)
									if (queuedItem) {
										removeFromQueue(queuedItem.id)
									}
									continue
								}
								merged.push(pending)
							}
							return applyOwnProfileOverlayRef.current(merged)
						})
						setHasHistory(true)
						clearHistoryTimeout()
						setHistoryError(null)
						break
					}
					case "message": {
						const serverMsg = chatEvent.message
						const queued = findQueuedMessageByContent(serverMsg.text)
						if (queued) {
							removeFromQueue(queued.id)
							setMessages((prev) =>
								applyOwnProfileOverlayRef.current(
									prev.map((msg) =>
										msg.id === queued.id
											? { ...serverMsg, status: "sent", error: undefined }
											: msg
									),
								)
							)
						} else {
							appendMessage(serverMsg)
						}
						break
					}
					case "reaction":
						setMessages((prev) =>
							applyReactionToggle(prev, chatEvent.messageId, chatEvent.userId, chatEvent.reaction)
						)
						break
					case "delete":
						removeMessage(chatEvent.messageId)
						break
					case "profile_updated":
						setMessages((prev) =>
							patchAuthorInMessages(prev, {
								userId: chatEvent.userId,
								username: chatEvent.username,
								avatar: chatEvent.avatar,
							}),
						)
						break
					case "error": {
						const rawMessage = chatEvent.rawMessage
						const queue = offlineQueueRef.current
						const pendingInQueue = queue.filter((q) => q.status === "pending")
						const targetQueued = pendingInQueue.length > 0 ? pendingInQueue[0] : undefined
						if (targetQueued) {
							handleMessageError(rawMessage, targetQueued.id)
						} else {
							handleMessageError(rawMessage, undefined)
						}
						break
					}
					case "pong":
						if (pongTimeoutRef.current) {
							clearTimeout(pongTimeoutRef.current)
							pongTimeoutRef.current = null
						}
						break
					case "unknown":
					default:
						break
				}
			} catch (err) {
				console.error("Failed to parse WebSocket message", err)
			}
		}

		ws.onerror = (wsError) => {
			if (wsRef.current !== ws || disposedRef.current) return
			setStatus("error")
			if (!hasHistory) {
				setHistoryError(CHAT_ERROR_MESSAGES.LOAD_HISTORY_FAILED)
			}
			onError?.(wsError)
		}

		ws.onclose = () => {
			if (wsRef.current !== ws || disposedRef.current) return
			wsRef.current = null
			if (!hasHistory && !historyError) {
				setHistoryError(CHAT_ERROR_MESSAGES.LOAD_HISTORY_FAILED)
			}
			if (!disposedRef.current) {
				scheduleReconnectRef.current()
			}
		}
	}, [
		useMock,
		postId,
		closeSocket,
		clearHistoryTimeout,
		clearReconnectTimeout,
		hasHistory,
		historyError,
		onError,
		appendMessage,
		removeMessage,
		removeFromQueue,
		findQueuedMessageByContent,
		handleMessageError,
		getReadyState,
		flushQueue,
		clearPingTimers,
	])

	useEffect(() => {
		connectWebSocketRef.current = connectWebSocket
	}, [connectWebSocket])

	useEffect(() => {
		scheduleReconnectRef.current = scheduleReconnect
	}, [scheduleReconnect])

	// === Mock-режим ===
	useEffect(() => {
		if (useMock) {
			mockReadyStateRef.current = WebSocket.OPEN
			setStatus("connected")
			setIsReconnecting(false)
			setHasHistory(true)
			setHistoryError(null)

			if (typeof window !== "undefined") {
				(window as { __CHAT_MOCK_CONTROLLER?: ChatMockController }).__CHAT_MOCK_CONTROLLER = (
					newStatus: ConnectionStatus,
					options?: { hasHistory?: boolean }
				) => {
					setStatus(newStatus)
					if (newStatus === "connected") {
						mockReadyStateRef.current = WebSocket.OPEN
						setIsReconnecting(false)
						setError(null)
						setHistoryError(null)
						setHasHistory(true)
						if (offlineQueue.length > 0) {
							flushQueue()
						}
					} else if (newStatus === "disconnected" || newStatus === "error") {
						mockReadyStateRef.current = WebSocket.CLOSED
						setIsReconnecting(false)
						setError(CHAT_ERROR_MESSAGES.CONNECTION_LOST)
					} else if (newStatus === "reconnecting") {
						mockReadyStateRef.current = WebSocket.CONNECTING
						setIsReconnecting(true)
					} else if (newStatus === "connecting") {
						mockReadyStateRef.current = WebSocket.CONNECTING
					}
					if (options?.hasHistory !== undefined) {
						setHasHistory(options.hasHistory)
					}
					if (newStatus === "error" && options?.hasHistory === false) {
						setHistoryError(CHAT_ERROR_MESSAGES.LOAD_HISTORY_FAILED)
					}
				}
			}
			return
		}
		if (typeof window !== "undefined") {
			delete (window as { __CHAT_MOCK_CONTROLLER?: ChatMockController }).__CHAT_MOCK_CONTROLLER
		}
	}, [useMock, flushQueue, offlineQueue.length])

	useEffect(() => {
		if (useMock || typeof window === "undefined") return

		const syncNetwork = () => {
			if (disposedRef.current) return
			const online = isBrowserOnline()
			if (!online && !browserOfflineRef.current) {
				applyBrowserOffline()
			} else if (online && browserOfflineRef.current) {
				applyBrowserOnline()
			}
		}

		const onOffline = () => applyBrowserOffline()
		const onOnline = () => applyBrowserOnline()

		window.addEventListener("offline", onOffline)
		window.addEventListener("online", onOnline)
		const poll = window.setInterval(syncNetwork, NETWORK_POLL_MS)
		syncNetwork()
		return () => {
			window.removeEventListener("offline", onOffline)
			window.removeEventListener("online", onOnline)
			window.clearInterval(poll)
		}
	}, [useMock, applyBrowserOffline, applyBrowserOnline])

	useEffect(() => {
		if (status !== "connected") return
		setError((prev) => {
			if (
				prev === CHAT_ERROR_MESSAGES.QUEUED
				|| prev === CHAT_ERROR_MESSAGES.CONNECTION_LOST
			) {
				return null
			}
			return prev
		})
	}, [status])

	// === Эффект подключения/отключения ===
	useEffect(() => {
		disposedRef.current = false

		if (useMock) {
			return
		}

		if (!postId) {
			setStatus("disconnected")
			return
		}

		if (getReadyState() === WebSocket.OPEN) {
			setStatus("connected")
			return
		}

		connectWebSocketRef.current()

		return () => {
			disposedRef.current = true
			clearReconnectTimeout()
			clearHistoryTimeout()
			closeSocket()
			setStatus("disconnected")
			setIsReconnecting(false)
		}
		// isAuth в зависимостях: cookie-идентичность проверяется на handshake,
		// поэтому при login/logout нужно переоткрыть соединение, чтобы
		// получить/потерять права на отправку сообщений.
		// eslint-disable-next-line react-hooks/exhaustive-deps -- стабильно через refs
	}, [postId, isAuth, onError, appendMessage, removeMessage, useMock])

	// === Таймер для повторной попытки отправки очереди после reconnect ===
	useEffect(() => {
		if (status === "connected" && offlineQueue.length > 0) {
			const timer = setTimeout(() => {
				flushQueue()
			}, 500)
			return () => clearTimeout(timer)
		}
	}, [status, offlineQueue.length, flushQueue])

	// === Возврат ===
	return {
		messages,
		status,
		isReconnecting,
		hasHistory,
		historyError,
		error,
		clearError,
		sendMessage,
		sendReaction,
		sendDelete,
		retryConnect,
		offlineQueue,
	}
}
