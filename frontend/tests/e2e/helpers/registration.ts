import type { Locator } from "@playwright/test"
import { ensureCheckboxChecked } from "./checkbox"

const agreementNames = ["privacy_policy", "data_processing"] as const

/** Privacy + Terms в auth-модалке (Sign In social / Sign Up). */
export async function acceptAuthAgreements(modal: Locator) {
	for (const name of agreementNames) {
		await ensureCheckboxChecked(modal, { name })
	}
}

/** @deprecated alias — используйте acceptAuthAgreements */
export const acceptRegistrationAgreements = acceptAuthAgreements
