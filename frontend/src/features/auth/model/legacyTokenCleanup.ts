const LEGACY_TOKEN_KEY = "token"

export const clearLegacyLocalStorageToken = (): void => {
	try {
		if (localStorage.getItem(LEGACY_TOKEN_KEY) !== null) {
			localStorage.removeItem(LEGACY_TOKEN_KEY)
		}
	} catch {
		// localStorage can throw in private mode / disabled storage — ignore.
	}
}