// vite.config.ts
import { defineConfig, loadEnv } from "vite"
import react from "@vitejs/plugin-react-swc"
import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import svgr from "vite-plugin-svgr"
import { isBotUserAgent } from "./src/features/share-post/lib/isBotUserAgent"

const POST_DETAIL_PATH_RE = /^\/posts\/([0-9a-f-]+)$/i

export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, process.cwd(), "")
	const apiBaseUrl = env.VITE_BASE_URL || "http://localhost:8000"

	return {
		test: {
			environment: "jsdom",
			include: ["tests/unit/**/*.test.{ts,tsx}"],
			exclude: ["tests/e2e/**/*", "node_modules"],
			setupFiles: ["./tests/setup.ts"],
		},
		server: {
			proxy: {
				"/auth": {
					target: apiBaseUrl,
					changeOrigin: true,
					secure: false,
					bypass(req) {
						const url = req.url ?? ""

						if (
							req.method === "GET"
							&& (url.startsWith("/auth/password-reset/confirm")
							|| url.startsWith("/auth/social/callback")
							|| url.startsWith("/auth/social/complete-email")
							|| url.startsWith("/auth/complete-email"))
						) {
							return "/index.html"
						}

						if (req.method === "GET" && url.startsWith("/auth/oauth/")) {
							return null
						}

						return undefined
					},
				},
				"/posts": {
					target: apiBaseUrl,
					changeOrigin: true,
					secure: false,
					rewrite: (path) => path.replace(POST_DETAIL_PATH_RE, "/share/posts/$1"),
					bypass(req) {
						const url = req.url ?? ""
						const userAgent = req.headers["user-agent"]
						if (!POST_DETAIL_PATH_RE.test(url) || !isBotUserAgent(userAgent)) {
							return req.url
						}
					},
				},
			},
		},
		plugins: [react(), svgr(), tailwindcss()],
		resolve: {
			alias: {
				"@": resolve(__dirname, "./src"),
			},
		},
	}
})