export type PostActionVisibility = {
	showDropdown: boolean
	showEditInMenu: boolean
	showDeleteInMenu: boolean
	showEditInFooter: boolean
	showShareInFooter: boolean
}

export function getPostActionVisibility(options: {
	showDropdownMenu: boolean
	inProfile: boolean
	isAuth: boolean
	hasCurrentUser: boolean
	canEdit: boolean
	canDelete: boolean
	isDetailPage: boolean
	isPublished: boolean
}): PostActionVisibility {
	const {
		showDropdownMenu,
		inProfile,
		isAuth,
		hasCurrentUser,
		canEdit,
		canDelete,
		isDetailPage,
		isPublished,
	} = options
	const showDropdown = showDropdownMenu && (canEdit || canDelete) && !inProfile

	return {
		showDropdown,
		showEditInMenu: canEdit,
		showDeleteInMenu: canDelete,
		showEditInFooter: isAuth && hasCurrentUser && canEdit,
		// Share доступен только на detail-странице опубликованного поста —
		// не в ленте, не в Saved, не в профиле, и не для черновиков.
		showShareInFooter: isDetailPage && isPublished,
	}
}