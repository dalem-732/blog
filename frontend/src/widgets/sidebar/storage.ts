const SIDEBAR_COLLAPSED_KEY = "sidebar-collapsed"

export const loadSidebarCollapsed = (): boolean => {
	try {
		return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true"
	} catch {
		return false
	}
}

export const saveSidebarCollapsed = (collapsed: boolean) => {
	localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(collapsed))
}
