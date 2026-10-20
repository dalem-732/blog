import { Accordion } from "@/shared/accordion/Accordion"

const HelpPage = () => {
	return (
		<div className="flex gap-9 p-4 bg-background w-full">
			<div
				className={
					"flex flex-col gap-4 p-4 w-full border-border-gray rounded-lg shadow-soft "
					+ "bg-white overflow-x-hidden text-text-primary font-normal text-lg"
				}
			>
				<h1 className="text-lg font-semibold">Need help?</h1>
				<p className="text-base border-b border-[#E2E8F0] pb-8 mb-2">
					We’re here to help you. Find answers to common questions.
				</p>
				<div className="flex flex-col gap-4 p-6">
					<Accordion title="How to create post" className="border-b border-[#E2E8F0] pb-4">
						<p className="mt-4 text-sm md:text-base">
							To create post you need to go My Post and click to “Create Post”.
						</p>
					</Accordion>
					<Accordion title="How to delete post" className="border-b border-[#E2E8F0] pb-4">
						<p className="mt-4 text-sm md:text-base">
							To delete post you need to go My Post and click to “Delete Post”.
						</p>
					</Accordion>
				</div>
			</div>
		</div>
	)
}

export default HelpPage
