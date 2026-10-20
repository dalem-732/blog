type ToastListener = (message: string) => void

let toastListener: ToastListener | null = null

export function showToast(message: string) {
	toastListener?.(message)
}

export function setToastListener(listener: ToastListener | null) {
	toastListener = listener
}
