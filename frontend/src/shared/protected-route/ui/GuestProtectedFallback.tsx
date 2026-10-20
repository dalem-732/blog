import { Button } from "@/shared/button"

type GuestProtectedFallbackProps = {
	onSignIn: () => void
}

export const GuestProtectedFallback = ({ onSignIn }: GuestProtectedFallbackProps) => {
	return (
		<div
			className={
				"w-full bg-white rounded-r-lg rounded-b-lg pt-25 pb-25 flex flex-col gap-6 "
				+ "justify-center items-center text-center px-4"
			}
		>
			<div className="flex flex-col gap-3 text-text-primary max-w-121">
				<h2 className="text-2xl font-secondary font-normal md:text-3xl">Sign in required</h2>
				<p className="md:text-tablet-medium lg:text-lg text-text-secondary">
					This page is available to signed-in users only.
				</p>
			</div>
			<Button dataTestId="protected-guest-sign-in" onClick={onSignIn} size="big" padding="medium">
				Sign in
			</Button>
		</div>
	)
}
