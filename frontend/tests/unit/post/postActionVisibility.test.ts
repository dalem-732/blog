import { describe, expect, it } from "vitest"
import { getPostActionVisibility } from "@/entities/post/model/postActionVisibility"

const feedMenu = {
	showDropdownMenu: true,
	inProfile: false,
	isAuth: true,
	hasCurrentUser: true,
}

// Общий "нейтральный" контекст detail/published, чтобы не дублировать его
// в каждом кейсе, не относящемся к Share.
const detailPublished = {
	isDetailPage: true,
	isPublished: true,
}

describe("getPostActionVisibility", () => {
	it("owner in feed sees dropdown with Edit and Delete", () => {
		expect(
			getPostActionVisibility({
				...feedMenu,
				canEdit: true,
				canDelete: true,
				isDetailPage: false,
				isPublished: true,
			}),
		).toEqual({
			showDropdown: true,
			showEditInMenu: true,
			showDeleteInMenu: true,
			showEditInFooter: true,
			showShareInFooter: false,
		})
	})

	it("admin on someone else's post sees dropdown with Delete only", () => {
		expect(
			getPostActionVisibility({
				...feedMenu,
				canEdit: false,
				canDelete: true,
				isDetailPage: false,
				isPublished: true,
			}),
		).toEqual({
			showDropdown: true,
			showEditInMenu: false,
			showDeleteInMenu: true,
			showEditInFooter: false,
			showShareInFooter: false,
		})
	})

	it("non-owner user in feed does not see dropdown actions", () => {
		expect(
			getPostActionVisibility({
				...feedMenu,
				canEdit: false,
				canDelete: false,
				isDetailPage: false,
				isPublished: true,
			}),
		).toEqual({
			showDropdown: false,
			showEditInMenu: false,
			showDeleteInMenu: false,
			showEditInFooter: false,
			showShareInFooter: false,
		})
	})

	it("guest does not see footer Edit", () => {
		expect(
			getPostActionVisibility({
				showDropdownMenu: true,
				inProfile: false,
				isAuth: false,
				hasCurrentUser: false,
				canEdit: false,
				canDelete: false,
				isDetailPage: false,
				isPublished: true,
			}),
		).toEqual({
			showDropdown: false,
			showEditInMenu: false,
			showDeleteInMenu: false,
			showEditInFooter: false,
			showShareInFooter: false,
		})
	})

	it("profile list hides header dropdown even when user can delete", () => {
		expect(
			getPostActionVisibility({
				showDropdownMenu: false,
				inProfile: true,
				isAuth: true,
				hasCurrentUser: true,
				canEdit: true,
				canDelete: true,
				isDetailPage: false,
				isPublished: true,
			}),
		).toEqual({
			showDropdown: false,
			showEditInMenu: true,
			showDeleteInMenu: true,
			showEditInFooter: true,
			showShareInFooter: false,
		})
	})

	it("feed without dropdown menu flag hides header dropdown", () => {
		expect(
			getPostActionVisibility({
				showDropdownMenu: false,
				inProfile: false,
				isAuth: true,
				hasCurrentUser: true,
				canEdit: true,
				canDelete: true,
				isDetailPage: false,
				isPublished: true,
			}),
		).toEqual({
			showDropdown: false,
			showEditInMenu: true,
			showDeleteInMenu: true,
			showEditInFooter: true,
			showShareInFooter: false,
		})
	})

	// --- Share ---

	it("shows Share on the detail page of a published post", () => {
		expect(
			getPostActionVisibility({
				...feedMenu,
				canEdit: false,
				canDelete: false,
				...detailPublished,
			}).showShareInFooter,
		).toBe(true)
	})

	it("hides Share on the detail page of a draft (author viewing own unpublished post)", () => {
		expect(
			getPostActionVisibility({
				...feedMenu,
				canEdit: true,
				canDelete: true,
				isDetailPage: true,
				isPublished: false,
			}).showShareInFooter,
		).toBe(false)
	})

	it("hides Share in the feed even if the post is published", () => {
		expect(
			getPostActionVisibility({
				...feedMenu,
				canEdit: false,
				canDelete: false,
				isDetailPage: false,
				isPublished: true,
			}).showShareInFooter,
		).toBe(false)
	})

	it("hides Share in profile/Saved lists (inProfile) even on a published post", () => {
		expect(
			getPostActionVisibility({
				showDropdownMenu: false,
				inProfile: true,
				isAuth: true,
				hasCurrentUser: true,
				canEdit: true,
				canDelete: true,
				isDetailPage: false,
				isPublished: true,
			}).showShareInFooter,
		).toBe(false)
	})

	it("shows Share for a guest viewing the detail page of a published post", () => {
		expect(
			getPostActionVisibility({
				showDropdownMenu: false,
				inProfile: false,
				isAuth: false,
				hasCurrentUser: false,
				canEdit: false,
				canDelete: false,
				...detailPublished,
			}).showShareInFooter,
		).toBe(true)
	})
})