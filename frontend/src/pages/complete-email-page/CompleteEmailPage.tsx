import { useState } from "react"
import { useNavigate } from "react-router"
import { useAppDispatch } from "@/hooks/redux"
import { setSessionActive } from "@/features/auth/model/slice"
import axios from "axios"
import { BASE_URL } from "@/shared/api/config"
import { Button } from "@/shared/button"
import { Input } from "@/shared/input"
import { MailIcon } from "@/assets/icons"

const CompleteEmailPage = () => {
	const [email, setEmail] = useState("")
	const [error, setError] = useState<string | null>(null)
	const [loading, setLoading] = useState(false)
	const dispatch = useAppDispatch()
	const navigate = useNavigate()

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault()
		setError(null)
		setLoading(true)

		try {
			await axios.post(
				`${BASE_URL}/auth/complete-email`,
				{ email },
				{ withCredentials: true, skipGlobalServerError: true }
			)
			dispatch(setSessionActive())
			navigate("/", { replace: true })
		} catch (err) {
			if (axios.isAxiosError(err) && err.response?.status === 409) {
				setError("Email already registered")
			} else {
				setError("Failed to complete registration. Please try again.")
			}
		} finally {
			setLoading(false)
		}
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
				<form onSubmit={handleSubmit} className="flex flex-col gap-4">
					<div>
						<Input
							type="email"
							name="email"
							value={email}
							onChange={(e) => setEmail(e.target.value)}
							placeholder="name@example.com"
							label="Email"
							leftIcon={<MailIcon />}
							styles="pl-9.5"
							required
						/>
					</div>
					{error && <div className="text-rose-700 text-sm">{error}</div>}
					<Button type="submit" disabled={loading}>
						{loading ? "Submitting..." : "Continue"}
					</Button>
				</form>
			</div>
		</div>
	)
}

export default CompleteEmailPage