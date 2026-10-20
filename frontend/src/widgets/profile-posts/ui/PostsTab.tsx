import clsx from "clsx"
import type { TypeTabState } from "./ProfilePosts"

export const PostsTab = ({
	activeTab,
	setActiveTab,
}: {
	activeTab: TypeTabState
	setActiveTab: (tab: TypeTabState) => void
}) => {
	const backgroundNoActiveButton = "bg-[rgba(116,116,128,0.08)]"

	const activeTabStyle = "bg-white text-text-primary"
	const nonActiveTabStyle = `text-text-secondary ${backgroundNoActiveButton}`

	const defaultStyle = "cursor-pointer p-2 rounded-t-lg relative"
	const defaultRounded = "absolute bottom-0 w-4 h-4 z-2"
	const roundedRight = " -right-4  mask-[radial-gradient(circle_at_top_right,transparent_16px,black_17px)]"
	const roundedLeft = "right-0 mask-[radial-gradient(circle_at_top_left,transparent_16px,black_17px)]"

	return (
		<div>
			<button
				type="button"
				className={clsx(defaultStyle, {
					[activeTabStyle]: activeTab === "my",
					[nonActiveTabStyle]: activeTab !== "my",
				})}
				onClick={() => setActiveTab("my")}
				aria-selected={activeTab === "my"}
			>
				My posts
				<span
					className={clsx(
						{ [roundedRight]: activeTab === "my", [roundedLeft]: activeTab !== "my" },
						defaultRounded,
						"bg-white",
					)}
				/>
			</button>
			<button
				type="button"
				className={clsx(
					{ [activeTabStyle]: activeTab === "drafts", [nonActiveTabStyle]: activeTab !== "drafts" },
					defaultStyle,
				)}
				onClick={() => setActiveTab("drafts")}
				aria-selected={activeTab === "drafts"}
			>
				Drafts
				<span
					className={clsx(
						{ [activeTabStyle]: activeTab === "drafts", [nonActiveTabStyle]: activeTab !== "drafts" },
						roundedRight,
						defaultRounded,
					)}
				/>
			</button>
		</div>
	)
}