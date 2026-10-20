export interface IUserSettings {
	hideOnlineStatus: boolean
	chatNotifications: boolean
	likeNotifications: boolean
	pushNotifications: boolean
	blockedUsers: string[]
}

export const DEFAULT_USER_SETTINGS: IUserSettings = {
	hideOnlineStatus: false,
	chatNotifications: true,
	likeNotifications: true,
	pushNotifications: false,
	blockedUsers: [],
}
