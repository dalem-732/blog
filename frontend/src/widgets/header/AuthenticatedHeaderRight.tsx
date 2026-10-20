import { useEffect, useRef, useState } from "react"
import { NavLink, useLocation } from "react-router"
import { PlusIcon, BellIcon, UserIcon, AdminUserIcon, EditIcon } from "./icons-header"
import { DropdownMenu } from "./DropdownMenu"
import { HeaderButton } from "./HeaderButton"
import { Notifications } from "@/shared/notifications/Notifications"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { fetchInbox, useNotificationStream } from "@/entities/notification"
import { isAdmin } from "@/entities/user"

interface AuthenticatedHeaderRightProps {
	onProfileClick: () => void
	onSignOut: () => void
}

export const AuthenticatedHeaderRight = ({
	onProfileClick,
	onSignOut,
}: AuthenticatedHeaderRightProps) => {
	const dispatch = useAppDispatch()
	const location = useLocation()
	const [isDropdownOpen, setIsDropdownOpen] = useState(false)
	const [isNotificationsOpen, setIsNotificationsOpen] = useState(false)
	const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768)
	const notificationsRef = useRef<HTMLDivElement>(null)
	const profileRef = useRef<HTMLDivElement>(null)
	const currentUser = useAppSelector((state) => state.user.user)
	const unreadCount = useAppSelector((state) => state.notification.unreadCount)

	useNotificationStream({ isAuth: true })

	useEffect(() => {
		dispatch(fetchInbox())
	}, [location.key, dispatch])
	const ProfileIcon = isAdmin(currentUser) ? AdminUserIcon : UserIcon
	const profileTitle = isAdmin(currentUser) ? "Admin" : "Profile"

	useEffect(() => {
		const handleResize = () => {
			setIsMobile(window.innerWidth < 768)
		}

		window.addEventListener("resize", handleResize)
		return () => {
			window.removeEventListener("resize", handleResize)
		}
	}, [])

	useEffect(() => {
		const handlePointerDown = (event: PointerEvent) => {
			const target = event.target as Node
			const inNotifications = notificationsRef.current?.contains(target) ?? false
			const inProfile = profileRef.current?.contains(target) ?? false

			if (!inNotifications && !inProfile) {
				setIsDropdownOpen(false)
				setIsNotificationsOpen(false)
			}
		}

		document.addEventListener("pointerdown", handlePointerDown)
		return () => {
			document.removeEventListener("pointerdown", handlePointerDown)
		}
	}, [])

	const handleDropdownToggle = () => {
		setIsDropdownOpen(!isDropdownOpen)
		setIsNotificationsOpen(false)
	}

	const handleNotificationsToggle = () => {
		setIsNotificationsOpen((prev) => {
			if (!prev) {
				dispatch(fetchInbox())
			}
			return !prev
		})
		setIsDropdownOpen(false)
	}

	const handleCloseNotifications = () => {
		setIsNotificationsOpen(false)
	}

	return isMobile
		? (
			<div className="flex items-center gap-2 md:gap-2 flex-1 justify-end">
				<div className="flex items-center gap-1">
					<NavLink to="/posts/new">
						<HeaderButton className="hover:bg-[#236562]" title="New post">
							<PlusIcon className="w-6 h-6" stroke="white" strokeWidth={1.8} />
						</HeaderButton>
					</NavLink>
					<div className="relative" ref={notificationsRef}>
						<HeaderButton
							onClick={handleNotificationsToggle}
							className="hover:bg-[#236562] relative"
							title="Notifications"
							dataTestId="header-notifications-btn-mobile"
						>
							<BellIcon className="w-6 h-6" stroke="white" />
							{unreadCount > 0 && (
								<span
									data-testid="header-notifications-badge"
									className={
										"absolute -top-1 -right-1 bg-red-600 text-white text-xs "
										+ "rounded-full w-5 h-5 flex items-center justify-center"
									}
								>
									{unreadCount > 99 ? "99+" : unreadCount}
								</span>
							)}
						</HeaderButton>
						{isNotificationsOpen && (
							<Notifications onClose={handleCloseNotifications} />
						)}
					</div>
					<div className="relative" ref={profileRef}>
						<HeaderButton
							onClick={handleDropdownToggle}
							className="hover:bg-[#236562]"
							title={profileTitle}
							dataTestId="header-profile-btn-mobile"
						>
							<ProfileIcon className="w-6 h-6" stroke="white" />
						</HeaderButton>
						{isDropdownOpen && (
							<DropdownMenu
								onClose={() => setIsDropdownOpen(false)}
								onProfileClick={() => {
									setIsDropdownOpen(false)
									onProfileClick()
								}}
								onSignOut={() => {
									setIsDropdownOpen(false)
									onSignOut()
								}}
								isMobile={true}
								isOpen={isDropdownOpen}
							/>
						)}
					</div>
				</div>
			</div>
		)
		: (
			<div className="flex items-center gap-2 md:gap-2 flex-1 justify-end">
				<div className="flex items-center gap-3 mr-2">
					<NavLink to="/posts/new">
						<HeaderButton className="hover:bg-gray-100" title="New post">
							<EditIcon className="w-5 h-5" />
						</HeaderButton>
					</NavLink>
					<div className="relative" ref={notificationsRef}>
						<HeaderButton
							onClick={handleNotificationsToggle}
							className="hover:bg-gray-100 relative"
							title="Notifications"
							dataTestId="header-notifications-btn"
						>
							<BellIcon className="w-5 h-5 text-text-primary" />
							{unreadCount > 0 && (
								<span
									data-testid="header-notifications-badge"
									className={
										"absolute -top-1 -right-1 bg-red-600 text-white text-xs "
										+ "rounded-full w-5 h-5 flex items-center justify-center"
									}
								>
									{unreadCount > 99 ? "99+" : unreadCount}
								</span>
							)}
						</HeaderButton>
						{isNotificationsOpen && (
							<Notifications onClose={handleCloseNotifications} />
						)}
					</div>
					<div className="relative" ref={profileRef}>
						<HeaderButton
							onClick={handleDropdownToggle}
							className="hover:bg-gray-100"
							title={profileTitle}
							dataTestId="header-profile-btn"
						>
							<ProfileIcon className="w-5 h-5 text-text-primary" />
						</HeaderButton>
						{isDropdownOpen && (
							<DropdownMenu
								onClose={() => setIsDropdownOpen(false)}
								onProfileClick={() => {
									setIsDropdownOpen(false)
									onProfileClick()
								}}
								onSignOut={() => {
									setIsDropdownOpen(false)
									onSignOut()
								}}
								isMobile={false}
								isOpen={isDropdownOpen}
							/>
						)}
					</div>
				</div>
			</div>
		)
}