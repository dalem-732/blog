import { useEffect, useRef, useState } from "react"
import { useAppDispatch } from "@/hooks/redux"
import { privateApi } from "@/shared/api/config"
import type { InboxResponse, NotificationConnectionStatus } from "./types"
import { fetchInbox } from "./actions"
import { notificationReceived, unreadCountUpdated } from "./slice"
import { parseNotificationEvent } from "./parseNotificationEvent"

interface UseNotificationStreamOptions {
	isAuth: boolean
}

const POLLING_ENABLED = import.meta.env.VITE_NOTIFICATIONS_POLLING === "true"
const POLL_INTERVAL_MS = 30_000
const RECONNECT_BASE_MS = 1_000
const RECONNECT_MAX_MS = 30_000

const getReconnectDelay = (attempt: number) =>
	Math.min(RECONNECT_BASE_MS * 2 ** attempt, RECONNECT_MAX_MS)

export const useNotificationStream = ({ isAuth }: UseNotificationStreamOptions) => {
	const dispatch = useAppDispatch()
	const [status, setStatus] = useState<NotificationConnectionStatus>("disconnected")
	const wsRef = useRef<WebSocket | null>(null)
	const reconnectAttemptRef = useRef(0)
	const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
	const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
	const hadSuccessfulConnectionRef = useRef(false)
	const disposedRef = useRef(false)

	useEffect(() => {
		disposedRef.current = false

		const clearReconnectTimeout = () => {
			if (reconnectTimeoutRef.current) {
				clearTimeout(reconnectTimeoutRef.current)
				reconnectTimeoutRef.current = null
			}
		}

		const stopPolling = () => {
			if (pollIntervalRef.current) {
				clearInterval(pollIntervalRef.current)
				pollIntervalRef.current = null
			}
		}

		const pollUnreadCount = async () => {
			if (wsRef.current?.readyState === WebSocket.OPEN) {
				return
			}

			try {
				const response = await privateApi.get<InboxResponse>("/notifications/inbox", {
					params: { limit: 1, offset: 0 },
				})
				dispatch(unreadCountUpdated(response.data.unread_count))
			} catch {
				// Polling is a best-effort fallback until WS is available.
			}
		}

		const startPolling = () => {
			if (!POLLING_ENABLED || pollIntervalRef.current) {
				return
			}

			void pollUnreadCount()
			pollIntervalRef.current = setInterval(() => {
				void pollUnreadCount()
			}, POLL_INTERVAL_MS)
		}

		const scheduleReconnect = (connect: () => void) => {
			if (disposedRef.current) {
				return
			}

			const delay = getReconnectDelay(reconnectAttemptRef.current)
			reconnectAttemptRef.current += 1
			setTimeout(() => setStatus("disconnected"), 0)
			startPolling()
			reconnectTimeoutRef.current = setTimeout(connect, delay)
		}

		const closeActiveSocket = () => {
			const ws = wsRef.current
			if (!ws) {
				return
			}

			wsRef.current = null
			ws.onopen = null
			ws.onmessage = null
			ws.onerror = null
			ws.onclose = null
			if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
				ws.close()
			}
		}

		// Стрим доступен только авторизованным пользователям. Сама авторизация
		// на handshake решается по HttpOnly cookie (backend#54) — здесь мы
		// только решаем, стоит ли вообще пытаться подключаться.
		if (!isAuth) {
			clearReconnectTimeout()
			stopPolling()
			closeActiveSocket()
			reconnectAttemptRef.current = 0
			hadSuccessfulConnectionRef.current = false
			setTimeout(() => setStatus("disconnected"), 0)
			return () => {
				disposedRef.current = true
				clearReconnectTimeout()
				stopPolling()
				closeActiveSocket()
				// Не сбрасываем статус, так как компонент размонтируется
			}
		}

		const connect = () => {
			if (disposedRef.current) {
				return
			}

			clearReconnectTimeout()
			closeActiveSocket()

			// Никакого ?token= в URL — cookie уходит вместе с handshake-запросом.
			const wsBaseUrl = (import.meta.env.VITE_WS_BASE_URL || "ws://localhost:8000").replace(/\/$/, "")
			const wsUrl = `${wsBaseUrl}/notifications/stream`
			const ws = new WebSocket(wsUrl)
			wsRef.current = ws
			setTimeout(() => setStatus("connecting"), 0)

			ws.onopen = () => {
				if (wsRef.current !== ws || disposedRef.current) {
					return
				}

				stopPolling()
				reconnectAttemptRef.current = 0
				setTimeout(() => setStatus("connected"), 0)

				if (hadSuccessfulConnectionRef.current) {
					void dispatch(fetchInbox())
				}
				hadSuccessfulConnectionRef.current = true
			}

			ws.onmessage = (event) => {
				if (wsRef.current !== ws || disposedRef.current) {
					return
				}

				try {
					const data = JSON.parse(event.data)
					const streamEvent = parseNotificationEvent(data)

					switch (streamEvent.type) {
						case "notification.created":
							dispatch(notificationReceived({
								notification: streamEvent.notification,
								unread_count: streamEvent.unread_count,
							}))
							return
						case "unread_count.updated":
							dispatch(unreadCountUpdated(streamEvent.unread_count))
							return
						case "pong":
						case "unknown":
						default:
							return
					}
				} catch (error) {
					console.error("Failed to parse notification WebSocket message", error)
				}
			}

			ws.onerror = () => {
				if (wsRef.current !== ws || disposedRef.current) {
					return
				}
				setTimeout(() => setStatus("error"), 0)
			}

			ws.onclose = () => {
				if (wsRef.current !== ws || disposedRef.current) {
					return
				}

				wsRef.current = null
				scheduleReconnect(connect)
			}
		}

		connect()

		return () => {
			disposedRef.current = true
			clearReconnectTimeout()
			stopPolling()
			closeActiveSocket()
			reconnectAttemptRef.current = 0
			hadSuccessfulConnectionRef.current = false
			setTimeout(() => setStatus("disconnected"), 0)
		}
	}, [dispatch, isAuth])

	return { status }
}