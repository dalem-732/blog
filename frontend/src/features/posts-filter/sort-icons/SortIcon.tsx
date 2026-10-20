import type { PostSortDirection } from "../lib/postListSort"

type SortIconProps = {
	direction?: PostSortDirection
	className?: string
}

const strokeProps = {
	stroke: "currentColor",
	strokeWidth: 2,
	strokeLinecap: "round" as const,
	strokeLinejoin: "round" as const,
}

/** Ascending: arrow down. */
const ASC_ARROW = (
	<>
		<path d="M3 17L6 20L9 17" {...strokeProps} />
		<path d="M6 18V4" {...strokeProps} />
	</>
)

/** Descending: arrow up. */
const DESC_ARROW = (
	<>
		<path d="M3 7L6 4L9 7" {...strokeProps} />
		<path d="M6 6V20" {...strokeProps} />
	</>
)

/** Ascending: bars narrow → wide (top to bottom), vertically centered. */
const ASC_BARS = (
	<>
		<path d="M13 8H17" {...strokeProps} />
		<path d="M13 12H20" {...strokeProps} />
		<path d="M13 16H23" {...strokeProps} />
	</>
)

/** Descending: bars wide → narrow (top to bottom), vertically centered. */
const DESC_BARS = (
	<>
		<path d="M13 8H23" {...strokeProps} />
		<path d="M13 12H20" {...strokeProps} />
		<path d="M13 16H17" {...strokeProps} />
	</>
)

export const SortIcon = ({ direction = "desc", className }: SortIconProps) => {
	const isAscending = direction === "asc"

	return (
		<svg
			width="24"
			height="24"
			viewBox="0 0 24 24"
			fill="none"
			xmlns="http://www.w3.org/2000/svg"
			className={className}
			aria-hidden="true"
		>
			{isAscending ? ASC_BARS : DESC_BARS}
			{isAscending ? ASC_ARROW : DESC_ARROW}
		</svg>
	)
}
