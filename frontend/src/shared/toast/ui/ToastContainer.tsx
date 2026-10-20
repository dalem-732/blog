import { useEffect, useRef, useState } from "react"
import { setToastListener } from "../showToast"

const TOAST_DURATION_MS = 5000

export const ToastContainer = () => {
	const [message, setMessage] = useState<string | null>(null)
	const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

	useEffect(() => {
		setToastListener((nextMessage) => {
			setMessage(nextMessage)
			if (hideTimerRef.current) {
				clearTimeout(hideTimerRef.current)
			}
			hideTimerRef.current = setTimeout(() => {
				setMessage(null)
				hideTimerRef.current = null
			}, TOAST_DURATION_MS)
		})

		return () => {
			setToastListener(null)
			if (hideTimerRef.current) {
				clearTimeout(hideTimerRef.current)
			}
		}
	}, [])

	if (!message) {
		return null
	}

	return (
		<div
			className={
				"fixed bottom-6 left-1/2 z-[100] -translate-x-1/2 max-w-md w-[calc(100%-2rem)] "
				+ "rounded-lg border border-border-gray bg-white px-4 py-3 shadow-soft"
			}
			role="status"
			aria-live="polite"
			data-testid="app-toast"
		>
			<p className="text-sm text-text-primary text-center">{message}</p>
		</div>
	)
}
