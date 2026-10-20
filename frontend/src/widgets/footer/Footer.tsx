import React from "react"
import { Link } from "react-router"
import { useAppSelector } from "@/hooks/redux"

const linkClassName = "text-sm lg:text-base text-gray-700 hover:text-[#2D7A78] transition-colors"

export const Footer: React.FC = () => {
	const isAuth = useAppSelector((state) => state.auth.isAuth)

	const primaryLinks = [
		{ to: "/", label: "Home" },
		...(isAuth ? [{ to: "/saved", label: "Saved" }] : []),
		...(isAuth ? [{ to: "/settings", label: "Settings" }] : []),
		{ to: "/help", label: "Help" },
	]

	const secondaryLinks = [
		{ to: "/about", label: "About Us" },
		{ to: "/careers", label: "Careers / Jobs" },
		{ to: "/press", label: "Press" },
		{ to: "/blog", label: "Blog" },
	]

	const legalLinks = [
		{ to: "/terms", label: "Terms of Service" },
		{ to: "/privacy", label: "Privacy Policy" },
		{ to: "/personal-data-policy", label: "Personal Data Processing Policy" },
		{ to: "/cookie-policy", label: "Cookie Policy" },
		{ to: "/guidelines", label: "Community Guidelines" },
	]

	const contactInfo = {
		email: "support@postlink.com",
		address: [
			"42 Peterburgskaya Street, Office 12",
			"Moscow, 127018",
			"Russia",
		],
	}

	return (
		<footer className="bg-background-footer border-t border-dividing-line mt-auto">
			<div className="container mx-auto px-4 py-6 lg:py-8">
				<div className="grid grid-cols-2 gap-x-8 gap-y-4 lg:grid-cols-4 lg:gap-8">
					{/* Колонка 1 */}
					<div className="flex flex-col gap-2 lg:gap-3">
						{primaryLinks.map((link) => (
							<Link key={link.to} to={link.to} className={linkClassName}>
								{link.label}
							</Link>
						))}
					</div>

					{/* Колонка 2 */}
					<div className="flex flex-col gap-2 lg:gap-3">
						{secondaryLinks.map((link) => (
							<Link key={link.to} to={link.to} className={linkClassName}>
								{link.label}
							</Link>
						))}
					</div>

					{/* Колонка 3 */}
					<div className="flex flex-col gap-2 lg:gap-3">
						{legalLinks.map((link) => (
							<Link key={link.to} to={link.to} className={linkClassName}>
								{link.label}
							</Link>
						))}
					</div>

					{/* Колонка 4 */}
					<div className="flex flex-col gap-2 lg:gap-3">
						<Link to="/contact" className={linkClassName}>
							Contact Us
						</Link>
						<div className="text-sm lg:text-base text-gray-700">
							<p className="mb-1">
								Support:{" "}
								<a 
									href={`mailto:${contactInfo.email}`}
									className="text-[#2D7A78] hover:underline"
								>
									{contactInfo.email}
								</a>
							</p>
						</div>
						<div className="text-xs lg:text-sm text-gray-700">
							<p className="font-medium mb-1">Address:</p>
							{contactInfo.address.map((line) => (
								<p key={line}>{line}</p>
							))}
						</div>
					</div>
				</div>

				<div className="mt-6 pt-4 border-t border-border-footer-divider">
					<p className="text-xs text-gray-600 text-center">© 2026 PostLink, Inc.</p>
				</div>
			</div>
		</footer>
	)
}