export type AppLocale = "ru" | "en"

// Язык берём из локали браузера: русский для ru-*, английский для всего остального.
export const resolveLocale = (): AppLocale => {
	const language = globalThis.navigator?.language ?? ""

	return language.toLowerCase().startsWith("ru") ? "ru" : "en"
}
