import { SearchIcon } from "./icons-header"

export const HeaderSearch = () => {
	return (
		<div className="hidden md:block w-149 mx-auto">
			<div className="relative">
				<input
					type="text"
					placeholder="Search"
					className={
						"w-full px-4 py-2 pl-12 bg-gray-50 rounded-[100px] "
						+ "focus:outline-none focus:ring-2 focus:ring-brand hover:ring-2 hover:ring-brand "
						+ "font-[family-name:var(--font-family)]"
					}
				/>
				<SearchIcon
					className="w-6 h-6 absolute left-3 top-1/2 -translate-y-1/2"
					stroke="#727072"
				/>
			</div>
		</div>
	)
}
