// src/pages/social-complete-email/SocialCompleteEmailPage.tsx
import { useSearchParams } from "react-router"
import { BASE_URL } from "@/shared/api/config"
import { MailIcon } from "@/assets/icons"  // ✅ изменён импорт

const SocialCompleteEmailPage = () => {
	const [searchParams] = useSearchParams()
	const token = searchParams.get("token")

	if (!token) {
		return (
			<div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
				<div className="bg-white p-8 rounded-lg shadow-md max-w-md text-center">
					<h2 className="text-xl font-semibold text-red-600 mb-2">Invalid Link</h2>
					<p className="text-text-secondary mb-4">Missing or invalid registration token.</p>
					<a href="/" className="text-brand hover:underline">Go to Home</a>
				</div>
			</div>
		)
	}

	return (
		<div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
			<div className="w-full max-w-md bg-white rounded-2xl shadow-lg p-8">
				<h1 className="text-2xl font-bold text-text-primary text-center mb-6">
					Complete Your Registration
				</h1>
				<p className="text-text-secondary text-center mb-6">
					Please enter your email address to finish setting up your account.
				</p>
				<form
					data-testid="complete-email-form"
					method="POST"
					action={`${BASE_URL}/auth/oauth/vk/complete-email?token=${encodeURIComponent(token)}`}
					className="flex flex-col gap-4"
				>
					<input type="hidden" name="token" value={token} />
					<div>
						<label htmlFor="email" className="capitalize text-sm text-text-primary 
            md:text-tablet-small lg:text-lg"
						>
							Email
						</label>
						<div className="relative">
							<input
								type="email"
								name="email"
								id="email"
								autoComplete="username"
								placeholder="name@example.com"
								required
								className="border border-border-profile p-2 rounded-md text-sm w-full 
                text-text-primary pl-9.5"
							/>
							<span className="absolute top-1/2 -translate-y-1/2 text-text-secondary 
              pointer-events-none left-2"
							>
								<MailIcon />  {/* ✅ заменено */}
							</span>
						</div>
					</div>
					<button
						type="submit"
						className="inline-flex items-center justify-center text-center rounded-md text-sm font-family 
            transition-colors duration-400 ease-in-out py-2 px-3 w-fit min-w-35 max-w-full h-auto 
            text-text-main-button bg-background-button 
            shadow-button cursor-pointer hover:bg-background-button-hover"
					>
						Continue
					</button>
				</form>
			</div>
		</div>
	)
}

export default SocialCompleteEmailPage