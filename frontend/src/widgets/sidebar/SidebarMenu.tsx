import { NavLink } from "react-router"
import clsx from "clsx"
import { useAppSelector } from "@/hooks/redux"
import { getVisibleMenuItems } from "./items"

type SidebarMenuProps = {
	isCollapsed?: boolean
}

export const SidebarMenu = ({ isCollapsed = false }: SidebarMenuProps) => {
	const isAuth = useAppSelector((state) => state.auth.isAuth)

	return (
		<div
			className={clsx(
				"hidden md:flex shrink-0 self-stretch bg-background-aside overflow-hidden",
				"transition-[width] duration-200 ease-in-out",
				isCollapsed ? "w-[68px]" : "w-23.75 lg:w-58.75",
			)}
		>
			<aside
				className={clsx(
					"sticky top-17 flex flex-col text-4 w-full self-start",
					isCollapsed
						? "gap-1 px-4 py-4 items-start"
						: "gap-2 pl-6 pr-10 py-4 items-start lg:pr-6",
				)}
			>
				{getVisibleMenuItems(isAuth).map((item) => (
					<NavLink
						key={item.to}
						to={item.to}
						title={isCollapsed ? item.label : undefined}
						className={({ isActive }) =>
							clsx(
								"py-1.5 gap-3 flex",
								isActive ? "text-text-primary" : "text-text-secondary",
								"hover:text-[#2D7A78]",
								isCollapsed && "w-9 h-9 p-0 justify-center items-center gap-0",
							)
						}
					>
						<div>
							<item.icon />
						</div>
						<span
							className={clsx(
								"transition-opacity duration-150",
								isCollapsed ? "hidden" : "hidden lg:block",
							)}
						>
							{item.label}
						</span>
					</NavLink>
				))}
			</aside>
		</div>
	)
}