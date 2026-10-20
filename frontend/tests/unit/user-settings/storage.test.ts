import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { DEFAULT_USER_SETTINGS, type IUserSettings } from "@/entities/user-settings/model/types"
import { loadUserSettings, saveUserSettings } from "@/entities/user-settings/model/storage"

const USER_ID = "00000000-0000-0000-0000-000000000001"
const OTHER_USER_ID = "00000000-0000-0000-0000-000000000002"
const STORAGE_KEY = `user-settings:${USER_ID}`

const createLocalStorageMock = () => {
	const store = new Map<string, string>()

	return {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => {
			store.set(key, value)
		},
		removeItem: (key: string) => {
			store.delete(key)
		},
		clear: () => {
			store.clear()
		},
	}
}

describe("loadUserSettings", () => {
	beforeEach(() => {
		vi.stubGlobal("localStorage", createLocalStorageMock())
	})

	afterEach(() => {
		vi.unstubAllGlobals()
	})

	it("возвращает дефолты, если в localStorage нет записи", () => {
		expect(loadUserSettings(USER_ID)).toEqual(DEFAULT_USER_SETTINGS)
	})

	it("читает сохранённые настройки после saveUserSettings", () => {
		const settings: IUserSettings = {
			hideOnlineStatus: true,
			chatNotifications: false,
			likeNotifications: true,
			pushNotifications: true,
			blockedUsers: ["blocked-user"],
		}

		saveUserSettings(USER_ID, settings)

		expect(loadUserSettings(USER_ID)).toEqual(settings)
	})

	it("подставляет дефолты для отсутствующих полей в JSON", () => {
		localStorage.setItem(STORAGE_KEY, JSON.stringify({ hideOnlineStatus: true }))

		expect(loadUserSettings(USER_ID)).toEqual({
			hideOnlineStatus: true,
			chatNotifications: true,
			likeNotifications: true,
			pushNotifications: false,
			blockedUsers: [],
		})
	})

	it("возвращает дефолты при невалидном JSON", () => {
		localStorage.setItem(STORAGE_KEY, "{not-json")

		expect(loadUserSettings(USER_ID)).toEqual(DEFAULT_USER_SETTINGS)
	})

	it("возвращает дефолты, если JSON не объект", () => {
		localStorage.setItem(STORAGE_KEY, JSON.stringify("unexpected"))

		expect(loadUserSettings(USER_ID)).toEqual(DEFAULT_USER_SETTINGS)
	})

	it("фильтрует blockedUsers, оставляя только строки", () => {
		localStorage.setItem(
			STORAGE_KEY,
			JSON.stringify({
				blockedUsers: [1, "valid-user", null, "another-user", {}],
			}),
		)

		expect(loadUserSettings(USER_ID).blockedUsers).toEqual(["valid-user", "another-user"])
	})

	it("сохраняет chatNotifications=false, если поле явно false", () => {
		localStorage.setItem(
			STORAGE_KEY,
			JSON.stringify({
				chatNotifications: false,
			}),
		)

		expect(loadUserSettings(USER_ID).chatNotifications).toBe(false)
	})

	it("изолирует настройки по userId", () => {
		saveUserSettings(USER_ID, {
			...DEFAULT_USER_SETTINGS,
			hideOnlineStatus: true,
		})
		saveUserSettings(OTHER_USER_ID, {
			...DEFAULT_USER_SETTINGS,
			pushNotifications: true,
		})

		expect(loadUserSettings(USER_ID).hideOnlineStatus).toBe(true)
		expect(loadUserSettings(USER_ID).pushNotifications).toBe(false)
		expect(loadUserSettings(OTHER_USER_ID).pushNotifications).toBe(true)
		expect(loadUserSettings(OTHER_USER_ID).hideOnlineStatus).toBe(false)
	})
})

describe("saveUserSettings", () => {
	beforeEach(() => {
		vi.stubGlobal("localStorage", createLocalStorageMock())
	})

	afterEach(() => {
		vi.unstubAllGlobals()
	})

	it("записывает JSON в ключ user-settings:<userId>", () => {
		const settings: IUserSettings = {
			...DEFAULT_USER_SETTINGS,
			pushNotifications: true,
		}

		saveUserSettings(USER_ID, settings)

		expect(localStorage.getItem(STORAGE_KEY)).toBe(JSON.stringify(settings))
	})
})
