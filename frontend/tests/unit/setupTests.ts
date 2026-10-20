// tests/unit/setupTests.ts
import { vi } from "vitest"

// Глобальный мок localStorage для всех тестов
Object.defineProperty(globalThis, "localStorage", {
	value: {
		getItem: vi.fn(),
		setItem: vi.fn(),
		removeItem: vi.fn(),
		clear: vi.fn(),
	},
	writable: true,
	configurable: true,
})

// Мок для @/shared/api/config, чтобы избежать интерцепторов
vi.mock("@/shared/api/config", () => ({
	privateApi: {
		get: vi.fn(),
		post: vi.fn(),
		put: vi.fn(),
		delete: vi.fn(),
		interceptors: {
			request: { use: vi.fn(), eject: vi.fn() },
			response: { use: vi.fn(), eject: vi.fn() },
		},
	},
	publicApi: {
		get: vi.fn(),
		post: vi.fn(),
		put: vi.fn(),
		delete: vi.fn(),
		interceptors: {
			request: { use: vi.fn(), eject: vi.fn() },
			response: { use: vi.fn(), eject: vi.fn() },
		},
	},
	BASE_URL: "http://localhost:8000",
}))