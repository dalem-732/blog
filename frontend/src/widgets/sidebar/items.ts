import type { ComponentType } from "react"
import { HelpIcon, HomeIcon, SavedIcon, SettingsIcon } from "@/assets/icons"

interface MenuItem {
	to: string;
	label: string;
	icon: ComponentType;
	requiresAuth?: boolean;
}

export const menuItems: MenuItem[] = [
	{
		to: "/",
		label: "Home",
		icon: HomeIcon,
	},
	{
		to: "/saved",
		label: "Saved",
		icon: SavedIcon,
		requiresAuth: true,
	},
	{
		to: "/settings",
		label: "Settings",
		icon: SettingsIcon,
		requiresAuth: true,
	},
	{
		to: "/help",
		label: "Help",
		icon: HelpIcon,
	},
]

export function getVisibleMenuItems(isAuth: boolean) {
	return menuItems.filter((item) => !item.requiresAuth || isAuth)
}