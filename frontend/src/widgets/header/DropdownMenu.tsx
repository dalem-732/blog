interface DropdownMenuProps {
	onProfileClick: () => void
	onSignOut: () => void
	onClose: () => void
	isMobile: boolean
	isOpen: boolean
}

export const DropdownMenu = ({
	onProfileClick,
	onSignOut,
	onClose,
	isMobile,
	isOpen,
}: DropdownMenuProps) => {
	return (
		<>
			{isMobile && isOpen && (
				<div
					className="fixed inset-0 z-20 md:hidden"
					onClick={onClose}
					aria-hidden
				/>
			)}
			<div
				className={
					"absolute right-0 mt-2 w-48 bg-white rounded-md shadow-lg py-1 z-30 "
					+ (isMobile ? "" : "border border-gray-200")
				}
			>
				<button
					type="button"
					onClick={onProfileClick}
					data-testid="header-dropdown-profile-btn"
					className="block w-full text-left px-4 py-2 text-sm text-text-primary hover:bg-gray-100"
				>
					Profile
				</button>
				{isMobile ? null : <hr className="my-1 border-gray-200" />}
				<button
					type="button"
					onClick={onSignOut}
					className="block w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-gray-100"
				>
					Sign out
				</button>
			</div>
		</>
	)
}
