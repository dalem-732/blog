import { Button } from "@/shared/button"

interface IAuthTabs {
	btnActive: () => void
	isActiveIn: boolean
	isActiveUp: boolean
	testIdSuffix?: string
}

export const AuthTabs = ({ btnActive, isActiveIn, isActiveUp, testIdSuffix }: IAuthTabs) => {
	const suffix = testIdSuffix ? `-${testIdSuffix}` : ""
	return (
		<div className="hidden md:flex flex-wrap gap-2 text-[14px] mb-4">
			<Button
				border={true}
				onClick={() => !isActiveIn && btnActive()}
				variant={isActiveIn ? "primary" : "secondary"}
				styles="text-[14px] !min-w-50 py-3 rounded-r-lg shadow-[-4px_4px_8px_rgba(0,0,0,0.1)]"
				dataTestId={`auth-tab-signin${suffix}`}
			>
				Sign In
			</Button>
			<Button
				border={true}
				onClick={() => !isActiveUp && btnActive()}
				variant={isActiveUp ? "primary" : "secondary"}
				styles={
					"!min-w-50 relative text-black px-12 py-[11.5px] rounded-r-lg "
						+ "shadow-[4px_4px_8px_rgba(0,0,0,0.1)]"
				}
				dataTestId={`auth-tab-signup${suffix}`}
			>
				Sign Up
			</Button>
		</div>
	)
}
