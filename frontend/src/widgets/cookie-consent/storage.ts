const COOKIE_CONSENT_KEY = "cookie-consent"
const COOKIE_CONSENT_ACCEPTED = "accepted"

export const loadCookieConsent = (): boolean => {
	try {
		return localStorage.getItem(COOKIE_CONSENT_KEY) === COOKIE_CONSENT_ACCEPTED
	} catch {
		return false
	}
}

export const saveCookieConsent = () => {
	try {
		localStorage.setItem(COOKIE_CONSENT_KEY, COOKIE_CONSENT_ACCEPTED)
	} catch {
		// localStorage can throw in private mode / disabled storage - ignore.
	}
}
