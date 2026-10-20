import { Button } from "@/shared/button"

type LoadErrorStateProps = {
	message?: string
	onRetry: () => void
}

const retryButtonWrapperClassName
	= "self-center w-full max-w-[412px] "
	+ "[&_button]:!w-full [&_button]:!max-w-[412px] [&_button]:!min-h-[50px] [&_button]:!h-auto "
	+ "[&_button]:flex [&_button]:items-center [&_button]:justify-center"

export const LoadErrorState = ({
	message = "Failed to load data. Please try again.",
	onRetry,
}: LoadErrorStateProps) => {
	return (
		<div className="flex flex-col justify-center w-full min-w-0 px-4 box-border">
			<p
				className={
					"font-family font-normal not-italic text-title-medium leading-title-medium "
					+ "tracking-normal text-center text-text-primary mb-6"
				}
			>
				{message}
			</p>
			<div className={retryButtonWrapperClassName}>
				<Button onClick={onRetry}>Try again</Button>
			</div>
		</div>
	)
}
