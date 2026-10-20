import { useState } from "react"
import { Link } from "react-router"
import { Button } from "@/shared/button"
import { resolveCookieConsentCopy } from "./content"
import { loadCookieConsent, saveCookieConsent } from "./storage"

export const CookieConsent = () => {
	const [isAccepted, setIsAccepted] = useState(() => loadCookieConsent())
	const copy = resolveCookieConsentCopy()

	if (isAccepted) {
		return null
	}

	const handleAccept = () => {
		saveCookieConsent()
		setIsAccepted(true)
	}

	return (
		<div
			className={
				"fixed bottom-3 left-1/2 z-100 -translate-x-1/2 "
				+ "w-[calc(100%-1.5rem)] max-w-84 rounded-xl px-4 py-4 "
				+ "border border-brand/30 bg-white shadow-card-profile "
				+ "lg:bottom-6 lg:max-w-md lg:rounded-2xl lg:px-6 lg:py-5"
			}
			role="region"
			aria-label={copy.ariaLabel}
			data-testid="cookie-consent"
		>
			<p className="text-sm font-medium text-text-primary lg:text-base">{copy.title}</p>
			<p className="mt-2 text-xs text-text-secondary lg:mt-3 lg:text-sm">
				{copy.text}
				<Link to="/cookie-policy" className="text-brand underline hover:text-background-button-hover">
					{copy.policyLabel}
				</Link>
			</p>
			<div className="mt-3 flex justify-center lg:mt-4">
				<Button variant="primary" onClick={handleAccept} dataTestId="cookie-consent-accept">
					{copy.accept}
				</Button>
			</div>
		</div>
	)
}
