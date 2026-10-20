import { NavLink } from "react-router"
import { useAppSelector } from "@/hooks/redux"
import { getVisibleMenuItems } from "./items"

export const MobileSideBarMenu = ({ handleClose, isOpen }: { handleClose: () => void; isOpen: boolean }) => {
	const isAuth = useAppSelector((state) => state.auth.isAuth)

	return (
		<>
			{/*
				Оверлей начинается с top-14 (высота мобильного хедера), а не inset-0,
				чтобы никогда не перекрывать сам бургер — повторный клик по нему всегда доходит
				до кнопки. pointer-events-none в закрытом состоянии — на случай если высота
				хедера где-то отличается.
			*/}
			<button
				type="button"
				aria-label="Close menu"
				aria-hidden={!isOpen}
				tabIndex={isOpen ? 0 : -1}
				className={
					"fixed inset-x-0 bottom-0 top-14 z-2 border-0 bg-black/20 p-0 md:hidden "
					+ "transition-opacity duration-200 ease-out "
					+ (isOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none")
				}
				onClick={handleClose}
			/>
			<aside
				aria-hidden={!isOpen}
				className={
					"md:hidden absolute z-30 flex w-23.75 h-auto p-4 text-3.5 translate-y-7 "
					+ "bg-background border border-dividing-line rounded-bl-md rounded-br-md "
					+ "rounded-tr-md flex-col gap-6 "
					+ "transition-[transform,opacity] duration-200 ease-out "
					+ (isOpen
						? "translate-x-0 opacity-100 pointer-events-auto"
						: "-translate-x-full opacity-0 pointer-events-none")
				}
			>
				{getVisibleMenuItems(isAuth).map((item) => (
					<NavLink
						onClick={handleClose}
						key={item.to}
						to={item.to}
						tabIndex={isOpen ? 0 : -1}
						className={({ isActive }) =>
							`py-1.5 gap-3 flex ${isActive ? "text-text-primary" : "text-text-secondary"} `
							+ "hover:text-[#2D7A78]"
						}
					>
						<div className="hidden md:block">
							<item.icon />
						</div>
						<span className="md:hidden lg:block">{item.label}</span>
					</NavLink>
				))}
			</aside>
		</>
	)
}