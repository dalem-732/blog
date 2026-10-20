import { DEFAULT_USER_SETTINGS, type IUserSettings } from "./types"

const storageKey = (userId: string) => `user-settings:${userId}`

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null

const parseUserSettings = (value: unknown): IUserSettings | null => {
	if (!isRecord(value)) {
		return null
	}

	return {
		hideOnlineStatus: Boolean(value.hideOnlineStatus),
		chatNotifications: value.chatNotifications !== false,
		likeNotifications: value.likeNotifications !== false,
		pushNotifications: Boolean(value.pushNotifications),
		blockedUsers: Array.isArray(value.blockedUsers)
			? value.blockedUsers.filter((item): item is string => typeof item === "string")
			: [],
	}
}

export const loadUserSettings = (userId: string): IUserSettings => {
	try {
		const raw = localStorage.getItem(storageKey(userId))
		if (!raw) {
			return DEFAULT_USER_SETTINGS
		}

		return parseUserSettings(JSON.parse(raw)) ?? DEFAULT_USER_SETTINGS
	} catch {
		return DEFAULT_USER_SETTINGS
	}
}

export const saveUserSettings = (userId: string, settings: IUserSettings) => {
	localStorage.setItem(storageKey(userId), JSON.stringify(settings))
}
