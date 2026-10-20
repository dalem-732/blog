/** Browser network status. DevTools Offline and OS airplane mode set this to false. */
export function isBrowserOnline(): boolean {
	if (typeof navigator === "undefined") return true
	return navigator.onLine !== false
}
