import { useCallback, useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router"
import { fetchUser } from "@/entities/user/model/actions"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { isHttpServerError, LoadErrorState } from "@/shared/server-error"
import { UserProfile } from "@/widgets/user-profile/UserProfile"
import { ProfilePosts } from "@/widgets/profile-posts"
import { PageTitleBar } from "@/shared/page-title-bar"
import { Button } from "@/shared/button"
import { Spinner } from "@/shared/spinner"

type ProfileLoadStatus = "loading" | "ready" | "error"

const ProfilePage = () => {
	const [loadStatus, setLoadStatus] = useState<ProfileLoadStatus>("loading")
	const isInitialLoadDone = useRef(false)
	const dispatch = useAppDispatch()
	const navigate = useNavigate()
	const { isAuth } = useAppSelector((state) => state.auth)
	const { user, isLoading: userLoading } = useAppSelector((state) => state.user)
	const [isSaving, setIsSaving] = useState(false)
	const [isDirty, setIsDirty] = useState(false)

	const loadProfile = useCallback(() => {
		dispatch(fetchUser())
			.unwrap()
			.then(() => setLoadStatus("ready"))
			.catch((error) => {
				if (!isHttpServerError(error)) {
					setLoadStatus("error")
				}
			})
	}, [dispatch])

	useEffect(() => {
		if (!isInitialLoadDone.current) {
			isInitialLoadDone.current = true
			loadProfile()
			return
		}

		if (isAuth && !user) {
			loadProfile()
		}
	}, [loadProfile, isAuth, user])

	if (loadStatus === "loading") {
		return (
			<div className="flex flex-col gap-9 p-4 bg-background w-full">
				<PageTitleBar
					mainText="Profile"
					button={(
						<Button size="small" onClick={() => navigate("/")}>
							Close
						</Button>
					)}
				/>
				<div
					className={
						"flex items-center justify-center w-full pt-25 pb-25 "
						+ "bg-white rounded-md text-text-primary"
					}
				>
					<Spinner size={40} />
				</div>
			</div>
		)
	}

	if (loadStatus === "error") {
		return (
			<div className="flex flex-col gap-9 p-4 bg-background w-full">
				<PageTitleBar
					mainText="Profile"
					button={(
						<Button size="small" onClick={() => navigate("/")}>
							Close
						</Button>
					)}
				/>
				<div className="w-full bg-white rounded-md pt-4 pb-4">
					<LoadErrorState
						onRetry={() => {
							setLoadStatus("loading")
							loadProfile()
						}}
					/>
				</div>
			</div>
		)
	}

	return (
		<div className="flex flex-col gap-9 p-4 bg-background w-full">
			<PageTitleBar
				mainText="Profile"
				button={(
					<>
						<Button
							type="submit"
							form="profile-form"
							disabled={!user || !isDirty || isSaving || userLoading}
							size="small"
						>
							{isSaving ? "Saving..." : "Save"}
						</Button>
						<Button size="small" onClick={() => navigate("/")}>
							Close
						</Button>
					</>
				)}
			/>
			<div className="flex flex-col gap-11.5 grow items-center">
				<UserProfile onSavingChange={setIsSaving} onDirtyChange={setIsDirty} />
				<ProfilePosts />
			</div>
		</div>
	)
}

export default ProfilePage