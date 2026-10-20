import { LogoIcon } from "@/assets/icons"

export const PageLoader = () => {
	return (
		<div
			className={
				"flex flex-col items-center justify-center min-h-screen gap-5 bg-background"
			}
		>
			<div className="relative w-14 h-14">
				<div className="absolute inset-0 rounded-full border-4 border-dividing-line" />
				<div
					className={
						"absolute inset-0 rounded-full border-4 border-brand "
						+ "border-t-transparent animate-spin"
					}
				/>
			</div>
			<LogoIcon className="opacity-60" width={130} height={27} />
		</div>
	)
}