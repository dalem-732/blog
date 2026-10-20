import clsx from "clsx"

interface SpinnerProps {
	size?: number
	className?: string
}

/**
 * Компактный инлайн-спиннер для загрузки блоков контента (лента постов,
 * секции профиля и т.д.). Для полноэкранного лоадера (роутинг/Suspense)
 * используйте @/shared/page-loader вместо этого компонента.
 */
export const Spinner = ({ size = 40, className }: SpinnerProps) => (
	<div
		className={clsx("relative shrink-0", className)}
		style={{ width: size, height: size }}
		role="status"
		aria-label="Loading"
	>
		<div className="absolute inset-0 rounded-full border-4 border-dividing-line" />
		<div
			className={
				"absolute inset-0 rounded-full border-4 border-brand "
				+ "border-t-transparent animate-spin"
			}
		/>
	</div>
)