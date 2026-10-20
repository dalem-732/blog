import type { Options } from "easymde" // Импортируем типы из базовой библиотеки

export const getSimplemdeOptions = (editorId = "new"): Options => ({
	toolbar: [
		"bold",
		"italic",
		"strikethrough",
		"|",
		"heading",
		"quote",
		"|",
		"unordered-list",
		"ordered-list",
		"|",
		"link",
		"code",
	],
	autosave: {
		enabled: false,
		uniqueId: `postlink-editor-${editorId}`,
		delay: 1000,
	},
	spellChecker: false,
	status: false,
	lineWrapping: true,
})
