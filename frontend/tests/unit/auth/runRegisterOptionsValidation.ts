import type { FieldValues, Path, RegisterOptions } from "react-hook-form"

export type ValidationResult = true | string
type OptionalValidationResult = ValidationResult | undefined

function getRuleValue(rule: number | { value: number }): number {
	return typeof rule === "number" ? rule : rule.value
}

function getRuleMessage(rule: number | { value: number; message?: string }): string {
	if (typeof rule === "number") return "Invalid length"
	return typeof rule.message === "string" ? rule.message : "Invalid length"
}

type LooseRegisterOptions = RegisterOptions<FieldValues, string>

function getRequiredError(rules: LooseRegisterOptions, value: string): OptionalValidationResult {
	const required = (rules as unknown as { required?: unknown }).required
	if (required === undefined || required === false) return undefined
	if (value !== "") return undefined
	return typeof required === "string" ? required : true
}

function getLengthError(rules: LooseRegisterOptions, value: string): OptionalValidationResult {
	const minLength = (rules as unknown as { minLength?: unknown }).minLength
	const maxLength = (rules as unknown as { maxLength?: unknown }).maxLength

	const minLengthRule = minLength as number | { value: number; message?: string } | undefined
	const maxLengthRule = maxLength as number | { value: number; message?: string } | undefined

	if (minLengthRule !== undefined && value.length < getRuleValue(minLengthRule)) return getRuleMessage(minLengthRule)
	if (maxLengthRule !== undefined && value.length > getRuleValue(maxLengthRule)) return getRuleMessage(maxLengthRule)

	return undefined
}

function getPatternError(rules: LooseRegisterOptions, value: string): OptionalValidationResult {
	const pattern = (rules as unknown as { pattern?: unknown }).pattern
	if (!pattern) return undefined

	const regex = pattern instanceof RegExp ? pattern : (pattern as { value?: unknown }).value
	if (!(regex instanceof RegExp)) return undefined
	if (regex.test(value)) return undefined

	if (pattern instanceof RegExp) return "Invalid format"
	const message = (pattern as { message?: unknown }).message
	return typeof message === "string" ? message : "Invalid format"
}

function runValidate(validate: unknown, value: string, formValues: FieldValues): ValidationResult {
	if (!validate) return true

	if (typeof validate === "function") {
		const fn = validate as (v: string, fv: FieldValues) => unknown
		const result = fn(value, formValues)
		return result === true ? true : (result as string)
	}

	for (const rule of Object.values(validate as Record<string, unknown>)) {
		if (typeof rule !== "function") continue
		const fn = rule as (v: string, fv: FieldValues) => unknown
		const result = fn(value, formValues)
		if (result !== true) return result as string
	}

	return true
}

/** Запускает правила react-hook-form так же, как при submit поля (для unit-тестов). */
export function runRegisterOptionsValidation(
	rules: LooseRegisterOptions,
	value: string,
	formValues: FieldValues = {},
): ValidationResult {
	const requiredError = getRequiredError(rules, value)
	if (requiredError !== undefined) return requiredError === true ? true : requiredError

	const lengthError = getLengthError(rules, value)
	if (lengthError !== undefined) return lengthError === true ? true : lengthError

	const patternError = getPatternError(rules, value)
	if (patternError !== undefined) return patternError === true ? true : patternError

	const validate = (rules as unknown as { validate?: unknown }).validate
	return runValidate(validate, value, formValues)
}

// Типизированная обертка, чтобы unit-тесты могли передавать RegisterOptions<T, "конкретноеПоле">.
export function runRegisterOptionsValidationTyped<
	TFieldValues extends FieldValues,
	TName extends Path<TFieldValues>,
>(
	rules: RegisterOptions<TFieldValues, TName>,
	value: string,
	formValues: FieldValues = {},
): ValidationResult {
	const looseRules = rules as unknown as LooseRegisterOptions
	return runRegisterOptionsValidation(looseRules, value, formValues)
}
