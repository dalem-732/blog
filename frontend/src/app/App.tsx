// src/App.tsx
import { lazy, Suspense } from "react"
import { BrowserRouter, Route, Routes } from "react-router"
import { PageLoader } from "@/shared/page-loader"
import { CookieConsent } from "@/widgets/cookie-consent"
import "./styles/theme.css"

const HomeLayout = lazy(() => import("./layouts/HomeLayout"))
const PostsPage = lazy(() => import("@/pages/posts-page/PostsPage"))
const PostPage = lazy(() => import("@/pages/post-page/PostPage"))
const ProfilePage = lazy(() => import("@/pages/profile-page/ProfilePage"))
const SettingsPage = lazy(() => import("@/widgets/settings/ui/SettingsPage"))
const HelpPage = lazy(() => import("@/pages/help-page/HelpPage"))
const ChatPreviewPage = lazy(() => import("@/pages/chat-preview-page/ChatPreviewPage"))
const PostEditPage = lazy(() => import("@/pages/postEdit-page/PostEditPage"))
const PasswordResetConfirmPage = lazy(() =>
	import("@/pages/password-reset-page/PasswordResetConfirmPage")
)
const SavedPage = lazy(() => import("@/pages/Saved/SavedPage"))
const InfoPageRoute = lazy(() => import("@/pages/info-page/InfoPageRoute"))
const Error404Page = lazy(() => import("@/pages/errors/Error404Page"))
const ProtectedRoute = lazy(() =>
	import("@/shared/protected-route/ui/ProtectedRoute").then((module) => ({
		default: module.ProtectedRoute,
	}))
)
const ConfirmEmailPage = lazy(() => import("@/pages/confirm-email-page/ConfirmEmailPage"))
const CompleteEmailPage = lazy(() => import("@/pages/complete-email-page/CompleteEmailPage"))
const SocialCallbackPage = lazy(() => import("@/pages/social-callback-page/SocialCallbackPage"))
const SocialCompleteEmailPage = lazy(() => import("@/pages/social-complete-email/SocialCompleteEmailPage"))

function App() {
	return (
		<BrowserRouter>
			<Suspense fallback={<PageLoader />}>
				<Routes>
					<Route path="/" element={<HomeLayout />}>
						<Route index element={<PostsPage />} />
						<Route path="posts/:id" element={<PostPage />} />
						<Route
							path="profile"
							element={(
								<ProtectedRoute>
									<ProfilePage />
								</ProtectedRoute>
							)}
						/>
						<Route
							path="settings"
							element={(
								<ProtectedRoute>
									<SettingsPage />
								</ProtectedRoute>
							)}
						/>
						<Route path="help" element={<HelpPage />} />
						<Route path="chat-preview" element={<ChatPreviewPage />} />
						<Route
							path="posts/new"
							element={(
								<ProtectedRoute>
									<PostEditPage />
								</ProtectedRoute>
							)}
						/>
						<Route
							path="edit-post/:id"
							element={(
								<ProtectedRoute>
									<PostEditPage />
								</ProtectedRoute>
							)}
						/>
						<Route
							path="saved"
							element={(
								<ProtectedRoute>
									<SavedPage />
								</ProtectedRoute>
							)}
						/>
						<Route path="about" element={<InfoPageRoute pageKey="about" />} />
						<Route path="careers" element={<InfoPageRoute pageKey="careers" />} />
						<Route path="press" element={<InfoPageRoute pageKey="press" />} />
						<Route path="blog" element={<InfoPageRoute pageKey="blog" />} />
						<Route path="terms" element={<InfoPageRoute pageKey="terms" />} />
						<Route path="privacy" element={<InfoPageRoute pageKey="privacy" />} />
						<Route
							path="personal-data-policy"
							element={<InfoPageRoute pageKey="personal-data-policy" />}
						/>
						<Route
							path="cookie-policy"
							element={<InfoPageRoute pageKey="cookie-policy" />}
						/>
						<Route path="guidelines" element={<InfoPageRoute pageKey="guidelines" />} />
						<Route path="contact" element={<InfoPageRoute pageKey="contact" />} />
						<Route path="*" element={<Error404Page />} />
					</Route>

					{/* Отдельные страницы без общего лейаута */}
					<Route path="/auth/password-reset/confirm" element={<PasswordResetConfirmPage />} />
					<Route path="/confirm-email" element={<ConfirmEmailPage />} />
					<Route path="/auth/complete-email" element={<CompleteEmailPage />} />
					<Route path="/auth/social/complete-email" element={<SocialCompleteEmailPage />} />
					<Route path="/auth/social/callback" element={<SocialCallbackPage />} />
				</Routes>
			</Suspense>
			<CookieConsent />
		</BrowserRouter>
	)
}

export default App