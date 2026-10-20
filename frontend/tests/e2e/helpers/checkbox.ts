import { expect, type Locator, type Page } from "@playwright/test"

type CheckboxScope = Page | Locator

export type CheckboxTarget = { name: string } | { label: string }

function checkboxLocator(scope: CheckboxScope, target: CheckboxTarget): Locator {
	if ("name" in target) {
		return scope.locator(`input[type="checkbox"][name="${target.name}"]`)
	}
	return scope.getByRole("checkbox", { name: target.label })
}

export async function ensureCheckboxChecked(scope: CheckboxScope, target: CheckboxTarget) {
	const checkbox = checkboxLocator(scope, target)
	await checkbox.waitFor({ state: "attached" })

	if (await checkbox.isChecked()) {
		return
	}

	await checkbox.evaluate((element) => {
		(element as HTMLInputElement).click()
	})

	await expect(checkbox).toBeChecked()
}
