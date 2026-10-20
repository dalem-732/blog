import clsx from "clsx"

interface PaginationProps {
	currentPage: number
	totalPages: number
	onPageChange: (page: number) => void
}

type PageItem = number | "..."

const MAX_VISIBLE_PAGES = 5

const pageRange = (from: number, to: number): number[] =>
	Array.from({ length: to - from + 1 }, (_, index) => from + index)

const buildStartWindow = (totalPages: number): PageItem[] => [...pageRange(1, 4), "...", totalPages]

const buildEndWindow = (totalPages: number): PageItem[] => [1, "...", ...pageRange(totalPages - 3, totalPages)]

const buildMiddleWindow = (currentPage: number, totalPages: number): PageItem[] => [
	1,
	"...",
	...pageRange(currentPage - 1, currentPage + 1),
	"...",
	totalPages,
]

const getPageNumbers = (currentPage: number, totalPages: number): PageItem[] => {
	if (totalPages <= MAX_VISIBLE_PAGES) {
		return pageRange(1, totalPages)
	}
	if (currentPage <= 3) {
		return buildStartWindow(totalPages)
	}
	if (currentPage >= totalPages - 2) {
		return buildEndWindow(totalPages)
	}
	return buildMiddleWindow(currentPage, totalPages)
}

export const Pagination = ({ currentPage, totalPages, onPageChange }: PaginationProps) => {
	const pages = getPageNumbers(currentPage, totalPages)

	return (
		<div className="flex flex-wrap items-center justify-center gap-1 mt-6 mb-4">
			<button
				type="button"
				onClick={() => onPageChange(currentPage - 1)}
				disabled={currentPage === 1}
				className={clsx(
					"px-3 py-1.5 text-sm rounded-md transition-colors",
					currentPage === 1
						? "text-gray-400 cursor-not-allowed"
						: "text-text-secondary hover:bg-gray-100",
				)}
			>
				← Previous
			</button>

			{pages.map((page, index) =>
				page === "..."
					? (
						<span key={`ellipsis-after-${pages[index - 1]}`} className="px-3 py-1.5 text-text-secondary">
							...
						</span>
					)
					: (
						<button
							type="button"
							key={page}
							onClick={() => onPageChange(page)}
							className={clsx(
								"px-3 py-1.5 text-sm rounded-md transition-colors",
								currentPage === page
									? "bg-[#2D7A78] text-white"
									: "text-text-secondary hover:bg-gray-100",
							)}
						>
							{page}
						</button>
					),
			)}

			<button
				type="button"
				onClick={() => onPageChange(currentPage + 1)}
				disabled={currentPage === totalPages}
				className={clsx(
					"px-3 py-1.5 text-sm rounded-md transition-colors",
					currentPage === totalPages
						? "text-gray-400 cursor-not-allowed"
						: "text-text-secondary hover:bg-gray-100",
				)}
			>
				Next →
			</button>
		</div>
	)
}