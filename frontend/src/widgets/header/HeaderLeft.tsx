import { Link } from "react-router"
import { BurgerIcon/*, SearchIcon */ } from "./icons-header"
import { LogoIcon } from "@/assets/icons"
import { HeaderButton } from "./HeaderButton"

interface HeaderLeftProps {
	onMobileBurgerClick: () => void
	onDesktopBurgerClick?: () => void
}

export const HeaderLeft = ({ onMobileBurgerClick, onDesktopBurgerClick }: HeaderLeftProps) => {
	return (
		<div className="flex items-center gap-4">
			{/* Мобильная версия */}
			<div className="flex items-center gap-1 md:hidden">
				<HeaderButton
					onClick={onMobileBurgerClick}
					className="hover:bg-gray-100 text-white md:text-current"
					title="Toggle menu"
				>
					<BurgerIcon className="w-6 h-6" />
				</HeaderButton>
				{/* Скрыто: mobile header search button with SearchIcon */}
			</div>

			{/* Десктопная кнопка бургера (для сайдбара) */}
			{onDesktopBurgerClick && (
				<HeaderButton
					onClick={onDesktopBurgerClick}
					className="hidden md:flex hover:bg-gray-100"
					title="Toggle menu"
				>
					<BurgerIcon className="w-6 h-6" />
				</HeaderButton>
			)}

			{/* Логотип — ссылка на главную */}
			<div className="hidden md:block ml-0.75">
				<Link to="/" aria-label="Go to homepage">
					<LogoIcon />
				</Link>
			</div>
		</div>
	)
}
