// src/widgets/header/UnauthenticatedHeaderRight.tsx
import { PlusIcon, LogoutIcon } from "./icons-header"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import {
	dismissProtectedAuthModal,
	setIsOpenModal,
	setPendingRedirectPath,
} from "@/features/auth/model/slice"
import LoginModal from "@/features/auth/ui/login-modal/LoginModal"
import { HeaderButton } from "./HeaderButton"

export const UnauthenticatedHeaderRight = () => {
	const dispatch = useAppDispatch()
	const { isLoginModalOpen, protectedRoutePendingKey } = useAppSelector((state) => state.auth)

	const handleNewPostClick = () => {
		dispatch(setPendingRedirectPath("/posts/new"))
		dispatch(setIsOpenModal(true))
	}

	const handleSignInClick = () => {
		dispatch(setIsOpenModal(true))
	}

	const handleCloseModal = () => {
		dispatch(setPendingRedirectPath(null))
		if (protectedRoutePendingKey) {
			dispatch(dismissProtectedAuthModal())
			return
		}
		dispatch(setIsOpenModal(false))
	}

	return (
		<div className="flex items-center gap-2 md:gap-2 flex-1 justify-end">
			{/* Мобильная версия - неавторизованный */}
			<div className="flex items-center gap-2 md:hidden relative z-20">
				<HeaderButton
					onClick={handleNewPostClick}
					className="bg-white border border-white rounded-md hover:bg-gray-100 cursor-pointer flex-shrink-0"
					title="New post"
					dataTestId="header-new-post-btn-mobile"
				>
					<PlusIcon className="w-[21.6px] h-[21.6px]" stroke="#1a1a1a" strokeWidth={1.8} />
				</HeaderButton>
				<HeaderButton
					onClick={handleSignInClick}
					className="bg-white rounded-md hover:bg-gray-100 cursor-pointer flex-shrink-0"
					title="Sign in"
					dataTestId="header-signin-btn-mobile"
				>
					<LogoutIcon className="w-[21.6px] h-[21.6px]" stroke="#1a1a1a" strokeWidth={1.8} />
				</HeaderButton>
			</div>

			{/* Десктопная версия - неавторизованный */}
			<div className="hidden md:flex flex-wrap items-center justify-end gap-3 mr-2">
				<button
					onClick={handleNewPostClick}
					data-testid="header-new-post-btn"
					className="flex items-center justify-center px-4 w-fit min-w-23.75 min-h-9 h-auto py-2 
					border border-brand rounded-md hover:bg-gray-50 whitespace-nowrap 
					font-[family-name:var(--font-family)] text-sm cursor-pointer"
				>
					New post
				</button>
				<button
					onClick={handleSignInClick}
					data-testid="header-signin-btn"
					className="flex items-center justify-center px-6 w-fit min-w-20 min-h-9 h-auto py-2 
					bg-brand text-white rounded-md hover:bg-teal-700 whitespace-nowrap 
					font-[family-name:var(--font-family)] text-sm cursor-pointer"
				>
					Sign in
				</button>
			</div>

			{isLoginModalOpen && <LoginModal close={protectedRoutePendingKey ? handleCloseModal : undefined} />}
		</div>
	)
}