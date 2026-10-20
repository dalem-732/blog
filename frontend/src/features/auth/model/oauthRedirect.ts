const OAUTH_REDIRECT_KEY = "postlink:oauth:redirectPath"

export const setPendingOAuthRedirect = (path: string): void => {
	sessionStorage.setItem(OAUTH_REDIRECT_KEY, path)
}

export const getPendingOAuthRedirect = (): string | null => {
	return sessionStorage.getItem(OAUTH_REDIRECT_KEY)
}

export const clearPendingOAuthRedirect = (): void => {
	sessionStorage.removeItem(OAUTH_REDIRECT_KEY)
}