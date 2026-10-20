import { useState } from "react"
import { useNavigate } from "react-router"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { Logout } from "@/features/auth/model/actions"
import { MobileSideBarMenu } from "../sidebar/MobileSideBarMenu"
import { HeaderLeft } from "./HeaderLeft"
import { AuthenticatedHeaderRight } from "./AuthenticatedHeaderRight"
import { UnauthenticatedHeaderRight } from "./UnauthenticatedHeaderRight"

type HeaderProps = {
	onSidebarCollapseToggle?: () => void
}

export const Header = ({ onSidebarCollapseToggle }: HeaderProps) => {
	const [isSideBarOpen, setIsSideBarOpen] = useState(false)
	const navigate = useNavigate()

	const { isAuth } = useAppSelector((state) => state.auth)
	const dispatch = useAppDispatch()

	const handleMobileBurgerClick = () => {
		setIsSideBarOpen(!isSideBarOpen)
	}

	const handleSignOut = () => {
		dispatch(Logout())
		navigate("/")
	}

	const handleProfileClick = () => {
		navigate("/profile")
	}

	return (
		<header
			className={
				"sticky top-0 z-40 bg-brand md:bg-background-header md:border-b "
				+ "md:border-border-header p-4 h-14 md:h-17"
			}
		>
			<MobileSideBarMenu
				handleClose={() => setIsSideBarOpen(false)}
				isOpen={isSideBarOpen}
			/>

			<div className="flex items-center justify-between h-full">
				<HeaderLeft
					onMobileBurgerClick={handleMobileBurgerClick}
					onDesktopBurgerClick={onSidebarCollapseToggle}
				/>

				{/* HeaderSearch kept for future use */}

				{isAuth
					? (
						<AuthenticatedHeaderRight
							onProfileClick={handleProfileClick}
							onSignOut={handleSignOut}
						/>
					)
					: (
						<UnauthenticatedHeaderRight />
					)}
			</div>
		</header>
	)
}