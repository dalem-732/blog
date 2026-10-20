import { Error404 as Error404Icon } from "@/assets/icons"
import { NavLink } from "react-router"

const homeNavClassName
	= "rounded-md text-sm font-family transition-colors duration-400 ease-in-out "
	+ "text-text-main-button bg-background-button shadow-button cursor-pointer "
	+ "hover:bg-background-button-hover inline-flex items-center justify-center no-underline text-center"

const homeNavWrapperClassName
	= "self-center w-full max-w-[412px] "
	+ "[&_a]:!w-full [&_a]:!max-w-[412px] [&_a]:!min-h-[50px] [&_a]:!h-auto [&_a]:px-3 "
	+ "[&_a]:flex [&_a]:items-center [&_a]:justify-center"

const Error404Page = () => {
	return (
		<div className="flex flex-col justify-center w-full">
			<section className="flex flex-col justify-center max-w-[618px] self-center mb-[16px]">
				<div className="flex justify-center mb-[42px]">
					<Error404Icon />
				</div>
				<div className="flex flex-col text-center gap-[8px]">
					<h1
						className={
							"font-secondary font-normal not-italic text-4xl leading-[48px] "
							+ "tracking-normal [leading-trim:none]"
						}
					>
						<span className="block">404</span>
						<span className="block">Page not found</span>
					</h1>
					<p
						className={
							"font-family font-normal not-italic text-title-medium leading-title-medium "
							+ "tracking-normal text-center [leading-trim:none]"
						}
					>
						The page you are looking for does not exist or has been moved.
					</p>
				</div>
			</section>
			<div className={homeNavWrapperClassName}>
				<NavLink to="/" className={homeNavClassName}>
					Go to homepage
				</NavLink>
			</div>
		</div>
	)
}

export default Error404Page
