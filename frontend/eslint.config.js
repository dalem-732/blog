import js from "@eslint/js"
import stylistic from "@stylistic/eslint-plugin"
import globals from "globals"
import reactHooks from "eslint-plugin-react-hooks"
import reactRefresh from "eslint-plugin-react-refresh"
import tseslint from "typescript-eslint"
import { defineConfig, globalIgnores } from "eslint/config"

const stylisticSemicolon = {
	"@stylistic/semi": ["error", "never"],
	"@stylistic/no-extra-semi": "error",
}

// trailingComma — только Prettier (.prettierrc.json: "all"), в ESLint не дублируем

const stylisticTabIndent = {
	"@stylistic/indent": ["error", "tab", { SwitchCase: 1, tabLength: 4 }],
	"@stylistic/no-mixed-spaces-and-tabs": "error",
}

const stylisticDoubleQuotes = {
	"@stylistic/quotes": ["error", "double", { avoidEscape: true, allowTemplateLiterals: "always" }],
	"@stylistic/jsx-quotes": ["error", "prefer-double"],
}

const stylisticMaxLen = {
	// Как printWidth: 120 — полная длина строки, таб = 4 (tabWidth в .prettierrc.json)
	"@stylistic/max-len": ["error", { code: 120, tabWidth: 4 }],
}

const stylisticOperatorLinebreak = {
	// Согласовано с Prettier: experimentalOperatorPosition "start"
	"@stylistic/operator-linebreak": ["error", "before"],
}

const stylisticBrackets = {
	// Согласовано с Prettier: bracketSpacing true
	"@stylistic/object-curly-spacing": ["error", "always"],
	// Согласовано с Prettier: bracketSameLine false (не after-props)
	"@stylistic/jsx-closing-bracket-location": ["error", { nonEmpty: "tag-aligned", selfClosing: "tag-aligned" }],
}

const stylisticEndOfLine = {
	// Согласовано с Prettier endOfLine "lf" и .gitattributes eol=lf
	"@stylistic/linebreak-style": ["error", "unix"],
}

const stylisticMultilineTernary = {
	"@stylistic/multiline-ternary": ["error", "always-multiline"],
}

const stylisticJsxWrapMultilines = {
	"@stylistic/jsx-wrap-multilines": [
		"error",
		{
			declaration: "parens-new-line",
			assignment: "parens-new-line",
			return: "parens-new-line",
			arrow: "parens-new-line",
			condition: "parens-new-line",
			logical: "parens-new-line",
			prop: "parens-new-line",
			propertyValue: "parens-new-line",
		},
	],
}

export default defineConfig([
	globalIgnores(["dist"]),
	stylistic.configs["disable-legacy"],
	{
		files: ["**/*.{ts,tsx}"],
		extends: [
			js.configs.recommended,
			tseslint.configs.recommended,
			reactHooks.configs.flat.recommended,
			reactRefresh.configs.vite,
		],
		languageOptions: {
			ecmaVersion: 2020,
			globals: globals.browser,
		},
	},
	{
		files: ["**/*.{ts,tsx}"],
		plugins: {
			"@stylistic": stylistic,
		},
		rules: {
			...stylisticSemicolon,
			...stylisticTabIndent,
			...stylisticDoubleQuotes,
			...stylisticOperatorLinebreak,
			...stylisticBrackets,
			...stylisticEndOfLine,
			...stylisticMultilineTernary,
			...stylisticJsxWrapMultilines,
			...stylisticMaxLen,
		},
	},
])
