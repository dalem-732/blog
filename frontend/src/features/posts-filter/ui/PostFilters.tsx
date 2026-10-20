// src/features/posts-filter/ui/PostFilters.tsx

import { AccordionArrowIcon } from "@/assets/icons"
import { Input } from "@/shared/input"
import { SearchIcon } from "@/widgets/header/icons-header"
import clsx from "clsx"
import { useEffect, useRef, useState } from "react"
import { useSearchParams } from "react-router"
import { SortIcon } from "../sort-icons/SortIcon"
import { ClearFiltersIcon } from "../sort-icons/ClearFiltersIcon"
import {
	applyNormalizedDateRangeToParams,
	clearPostListFiltersFromParams,
	DEFAULT_POST_LIST_SORT,
	type PostListDateField,
} from "../lib/postListFilters"
import {
	applyPostSortToParams,
	getPostSortFields,
	parsePostSort,
	POST_SORT_FIELD_LABELS,
	type PostSortField,
} from "../lib/postListSort"
import { formatLocalDate, parseLocalDate } from "@/shared/utils/date"
import DatePicker from "react-datepicker"
import "react-datepicker/dist/react-datepicker.css"
import { registerLocale } from "react-datepicker"
import { enUS } from "date-fns/locale/en-US"
import "./postFiltersDateInput.css"
import "./postFiltersLayout.css"

registerLocale("en-US", enUS)

type PostFiltersProps = {
	className?: string;
	dateField?: PostListDateField;
	defaultSort?: string;
}

export const PostFilters = ({
	className,
	dateField = "published",
	defaultSort = DEFAULT_POST_LIST_SORT,
}: PostFiltersProps) => {
	const [isFieldOpen, setIsFieldOpen] = useState(false)
	const [searchParams, setSearchParams] = useSearchParams()

	const searchQuery = searchParams.get("search") || ""
	const sortQuery = searchParams.get("sort") || defaultSort
	const orderQuery = searchParams.get("order")
	const { field: sortField, direction: sortDirection } = parsePostSort(sortQuery, orderQuery)
	const sortFields = getPostSortFields(defaultSort)
	const popularQuery = searchParams.get("popular") === "true"
	const dateFromKey = dateField === "published" ? "published_from" : "updated_from"
	const dateToKey = dateField === "published" ? "published_to" : "updated_to"
	const dateFromQuery = searchParams.get(dateFromKey) || ""
	const dateToQuery = searchParams.get(dateToKey) || ""

	const [searchValue, setSearchValue] = useState(searchQuery)
	const dateFromRef = useRef<DatePicker>(null)
	const dateToRef = useRef<DatePicker>(null)

	// Функция для открытия календаря через ref
	const openDatePicker = (pickerRef: React.RefObject<DatePicker | null>) => {
		if (pickerRef.current) {
			pickerRef.current.setOpen(true)
		}
	}

	const openDatePickerFromEvent = (
		pickerRef: React.RefObject<DatePicker | null>,
		event: React.MouseEvent<HTMLLabelElement>,
	) => {
		if ((event.target as HTMLElement).closest(".react-datepicker-wrapper")) {
			return
		}
		openDatePicker(pickerRef)
	}

	// Синхронизация локального состояния с параметром URL
	useEffect(() => {
		// eslint-disable-next-line react-hooks/set-state-in-effect
		setSearchValue(searchQuery)
	}, [searchQuery])

	useEffect(() => {
		const timer = setTimeout(() => {
			const currentSearch = searchParams.get("search") || ""
			if (searchValue === currentSearch) return

			const newParams = new URLSearchParams(searchParams)
			if (searchValue) {
				newParams.set("search", searchValue)
			} else {
				newParams.delete("search")
			}
			setSearchParams(newParams)
		}, 400)
		return () => clearTimeout(timer)
	}, [searchValue, setSearchParams, searchParams])

	useEffect(() => {
		const newParams = new URLSearchParams(searchParams)
		if (!applyNormalizedDateRangeToParams(newParams, dateField)) return
		setSearchParams(newParams, { replace: true })
	}, [dateField, dateFromQuery, dateToQuery, searchParams, setSearchParams])

	const updateSearchParams = (mutate: (params: URLSearchParams) => void) => {
		const newParams = new URLSearchParams(searchParams)
		mutate(newParams)
		setSearchParams(newParams)
	}

	const handleSortFieldChange = (field: PostSortField) => {
		updateSearchParams((params) => {
			applyPostSortToParams(params, field, sortDirection)
		})
		setIsFieldOpen(false)
	}

	const handleSortDirectionToggle = () => {
		const nextDirection = sortDirection === "desc" ? "asc" : "desc"
		updateSearchParams((params) => {
			applyPostSortToParams(params, sortField, nextDirection)
		})
	}

	const handlePopularToggle = () => {
		updateSearchParams((params) => {
			if (popularQuery) {
				params.delete("popular")
			} else {
				params.set("popular", "true")
			}
		})
	}

	const handleDateChange = (key: string, value: string) => {
		updateSearchParams((params) => {
			if (value) {
				params.set(key, value)
			} else {
				params.delete(key)
			}
			applyNormalizedDateRangeToParams(params, dateField)
		})
	}

	const hasResettableFilters = Boolean(
		searchValue.trim() || popularQuery || dateFromQuery || dateToQuery,
	)

	const handleClearFilters = () => {
		setSearchValue("")
		updateSearchParams((params) => {
			clearPostListFiltersFromParams(params)
		})
	}

	const directionAriaLabel = sortDirection === "desc" ? "Sort descending" : "Sort ascending"

	// Используем парсинг с локальной датой
	const dateFromValue = parseLocalDate(dateFromQuery)
	const dateToValue = parseLocalDate(dateToQuery)

	return (
		<div className={clsx("@container w-full", className)}>
			<div className="post-filters-bar">
				<div className="post-filters-bar__search flex h-8 shrink-0 items-center gap-1.5">
					<div
						className={
							"flex h-8 w-35.75 shrink-0 items-center lg:w-51 "
							+ "[&>div]:gap-0 [&_label]:hidden"
						}
					>
						<Input
							type="text"
							name="filter-posts"
							value={searchValue}
							onChange={(e) => setSearchValue(e.target.value)}
							placeholder="Search"
							leftIcon={<SearchIcon className="w-4.75" />}
							styles="pl-10 bg-[#78788029] text-secondary !rounded-full !h-8 text-[14px]"
							iconPosition="left"
						/>
					</div>
					<button
						type="button"
						aria-label="Clear filters"
						onClick={handleClearFilters}
						className={clsx(
							"flex h-8 shrink-0 items-center justify-center overflow-hidden rounded-full border "
							+ "border-[#E3E4E4] bg-white text-text-primary transition-[width,opacity] "
							+ "duration-150 ease-out",
							hasResettableFilters
								? "w-8 opacity-100"
								: "pointer-events-none w-0 border-transparent opacity-0",
						)}
						tabIndex={hasResettableFilters ? 0 : -1}
						aria-hidden={!hasResettableFilters}
					>
						<ClearFiltersIcon />
					</button>
				</div>

				<div className="post-filters-bar__filters">
					{/* From date picker */}
					<label
						htmlFor="date-from-picker"
						className="flex min-h-8 h-auto w-fit items-center gap-2 text-[14px] text-text-primary shrink-0"
						onClick={(event) => openDatePickerFromEvent(dateFromRef, event)}
					>
						<span className="leading-none">From</span>
						<span className="post-filter-date-field">
							<DatePicker
								id="date-from-picker"
								ref={dateFromRef}
								selected={dateFromValue}
								onChange={(date: Date | null) => {
									const value = date ? formatLocalDate(date) : ""
									handleDateChange(dateFromKey, value)
								}}
								dateFormat="MM/dd/yyyy"
								locale="en-US"
								placeholderText="MM/DD/YYYY"
								className="post-filter-date-input"
								wrapperClassName="post-filter-date-picker"
								isClearable
								showMonthDropdown
								showYearDropdown
								dropdownMode="select"
							/>
						</span>
					</label>

					{/* To date picker */}
					<label
						htmlFor="date-to-picker"
						className="flex min-h-8 h-auto w-fit items-center gap-2 text-[14px] text-text-primary shrink-0"
						onClick={(event) => openDatePickerFromEvent(dateToRef, event)}
					>
						<span className="leading-none">To</span>
						<span className="post-filter-date-field">
							<DatePicker
								id="date-to-picker"
								ref={dateToRef}
								selected={dateToValue}
								onChange={(date: Date | null) => {
									const value = date ? formatLocalDate(date) : ""
									handleDateChange(dateToKey, value)
								}}
								dateFormat="MM/dd/yyyy"
								locale="en-US"
								placeholderText="MM/DD/YYYY"
								className="post-filter-date-input"
								wrapperClassName="post-filter-date-picker"
								isClearable
								showMonthDropdown
								showYearDropdown
								dropdownMode="select"
							/>
						</span>
					</label>

					<button
						type="button"
						aria-pressed={popularQuery}
						onClick={handlePopularToggle}
						className={clsx(
							"flex min-h-8 h-auto shrink-0 cursor-pointer items-center "
								+ "px-3.5 text-[14px] rounded-full border",
							popularQuery
								? "border-brand bg-brand text-white"
								: "border-[#E3E4E4] bg-white text-text-primary",
						)}
					>
						Popular
					</button>
				</div>

				<div className="post-filters-bar__sort relative flex min-h-8 h-auto shrink-0 items-center gap-1.5">
					<div className="relative">
						<button
							type="button"
							aria-label="Sort by field"
							onClick={() => setIsFieldOpen(!isFieldOpen)}
							className={
								"flex min-h-8 h-auto min-w-36 w-fit cursor-pointer border "
								+ "items-center justify-between gap-2 "
								+ "px-3.5 py-0 border-[#E3E4E4] text-[14px] rounded-full"
							}
						>
							<span>{POST_SORT_FIELD_LABELS[sortField]}</span>
							<AccordionArrowIcon className={isFieldOpen ? "rotate-180" : ""} />
						</button>
						{isFieldOpen && (
							<div
								className={
									"absolute right-0 top-full z-50 mt-1 min-w-36 "
									+ "rounded-2xl border border-[#E3E4E4] bg-[#f9faf9] py-1"
								}
							>
								{sortFields.map((fieldOption) => (
									<button
										key={fieldOption}
										type="button"
										onClick={() => handleSortFieldChange(fieldOption)}
										className={clsx(
											"w-full px-3.5 py-2 text-left text-[14px]",
											fieldOption === sortField && "font-medium",
										)}
									>
										{POST_SORT_FIELD_LABELS[fieldOption]}
									</button>
								))}
							</div>
						)}
					</div>
					<button
						type="button"
						aria-label={directionAriaLabel}
						onClick={handleSortDirectionToggle}
						className={
							"flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border "
							+ "border-brand bg-brand text-white"
						}
					>
						<SortIcon direction={sortDirection} />
					</button>
				</div>
			</div>
		</div>
	)
}