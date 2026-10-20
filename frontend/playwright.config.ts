import { createRequire } from "node:module"
import { defineConfig, devices } from "@playwright/test"
import path from "node:path"
import { fileURLToPath } from "node:url"

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const require = createRequire(import.meta.url)
const { getDevServerUrl } = require("./scripts/e2e-env.cjs")

const devServerUrl = getDevServerUrl()

// Используем абсолютный путь к скрипту для надёжности
const scriptPath = path.join(__dirname, "scripts", "preview-with-mock.cjs")
const webServerCommand = process.env.E2E_WEB_SERVER === "dev"
	? `node "${path.join(__dirname, "scripts", "dev-with-mock.cjs")}"`
	: `node "${scriptPath}"`

// Увеличиваем таймауты для стабильности
const E2E_TEST_TIMEOUT = 120_000        // 2 минуты на тест
const E2E_EXPECT_TIMEOUT = 30_000       // 30 секунд на expect
const E2E_ACTION_TIMEOUT = 60_000       // 60 секунд на действия

const reuseExistingServer = process.env.E2E_REUSE_SERVER === "1"
    || process.env.E2E_WEB_SERVER === "dev"

export default defineConfig({
	testDir: "tests/e2e",
	timeout: E2E_TEST_TIMEOUT,
	expect: { timeout: E2E_EXPECT_TIMEOUT },
	forbidOnly: !!process.env.CI,
	workers: process.env.PLAYWRIGHT_WORKERS ? Number(process.env.PLAYWRIGHT_WORKERS) : undefined,
	retries: process.env.CI ? 1 : 0,
	reporter: "list",
	use: {
		baseURL: devServerUrl,
		headless: true,
		viewport: { width: 1280, height: 800 },
		actionTimeout: E2E_ACTION_TIMEOUT,
		ignoreHTTPSErrors: true,
		// Баннер cookie висит внизу по центру и перехватывает клики по футеру,
		// поэтому во всех тестах согласие считаем уже данным. Спека самого
		// баннера сбрасывает это через test.use({ storageState: ... }).
		storageState: {
			cookies: [],
			origins: [
				{
					origin: devServerUrl,
					localStorage: [{ name: "cookie-consent", value: "accepted" }],
				},
			],
		},
	},
	projects: [
		{ name: "chromium", use: { ...devices["Desktop Chrome"] } },
	],
	webServer: {
		command: webServerCommand,
		url: devServerUrl,
		reuseExistingServer,
		timeout: 300_000, // 5 минут на запуск сервера
	},
})