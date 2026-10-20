import { Error500 as Error500Icon } from "@/assets/icons"
import { Button } from "@/shared/button"
import { retryServerError } from "../retryServerError"

type ServerErrorStateProps = {
	onRetry?: () => void
}

const retryButtonWrapperClassName
	= "self-center w-full max-w-[412px] "
	+ "[&_button]:!w-full [&_button]:!max-w-[412px] [&_button]:!min-h-[50px] [&_button]:!h-auto "
	+ "[&_button]:flex [&_button]:items-center [&_button]:justify-center"

export const ServerErrorState = ({ onRetry = retryServerError }: ServerErrorStateProps) => {
	return (
		<div className="flex flex-col justify-center w-full">
			<section className="flex flex-col justify-center max-w-[618px] self-center mb-[16px]">
				<div className="flex justify-center mb-[42px]">
					<Error500Icon />
				</div>
				<div className="flex flex-col text-center gap-[8px]">
					<h1
						className={
							"font-secondary font-normal not-italic text-4xl leading-[48px] "
							+ "tracking-normal [leading-trim:none]"
						}
					>
						<span className="block">500</span>
						<span className="block">Internal Server Error</span>
					</h1>
					<p
						className={
							"font-family font-normal not-italic text-title-medium leading-title-medium "
							+ "tracking-normal text-center [leading-trim:none]"
						}
					>
						Something went wrong on our servers. We&apos;re working to fix it as soon as possible.
						{" "}
						Please try again later.
					</p>
				</div>
			</section>
			<div className={retryButtonWrapperClassName}>
				<Button onClick={onRetry}>Try again</Button>
			</div>
		</div>
	)
}
