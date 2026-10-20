// src/widgets/settings/ui/SettingsPage.tsx
import { useCallback, useEffect, useState } from "react"
import { useNavigate } from "react-router"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { Button } from "@/shared/button"
import { PageTitleBar } from "@/shared/page-title-bar"
import { isHttpServerError, LoadErrorState } from "@/shared/server-error"
import { SettingsAccount } from "@/widgets/settings/ui/SettingsAccount"
import { fetchUser } from "@/entities/user/model/actions"
import { Spinner } from "@/shared/spinner"

type SettingsLoadStatus = "loading" | "ready" | "error"

const SettingsPage = () => {
	const [loadStatus, setLoadStatus] = useState<SettingsLoadStatus>("loading")
	const dispatch = useAppDispatch()
	const navigate = useNavigate()
	// Сессия — это факт наличия cookie, а не что-то, что можно проверить
	// через localStorage. isAuth уже подтверждён либо через bootstrap
	// (GET /users/me), либо ProtectedRoute вообще не пустил бы сюда гостя.
	const isAuth = useAppSelector((state) => state.auth.isAuth)

	const loadSettings = useCallback(async () => {
		setLoadStatus("loading")
		try {
			await dispatch(fetchUser()).unwrap()
			setLoadStatus("ready")
		} catch (error) {
			if (isAuth && !isHttpServerError(error)) {
				setLoadStatus("error")
			} else {
				setLoadStatus("ready")
			}
		}
	}, [dispatch, isAuth])

	useEffect(() => {
		// eslint-disable-next-line react-hooks/set-state-in-effect
		void loadSettings()
	}, [loadSettings])

	const pageTitle = (
		<PageTitleBar
			mainText="Settings"
			button={(
				<Button size="small" onClick={() => navigate("/")}>
					Close
				</Button>
			)}
		/>
	)

	let content

	if (loadStatus === "loading") {
		content = (
			<div
				className={
					"flex items-center justify-center w-full pt-25 pb-25 "
					+ "bg-white rounded-r-lg rounded-b-lg text-text-primary"
				}
			>
				<Spinner size={40} />
			</div>
		)
	} else if (loadStatus === "error") {
		content = (
			<div className="w-full bg-white rounded-r-lg rounded-b-lg pt-4 pb-4">
				<LoadErrorState onRetry={() => loadSettings()} />
			</div>
		)
	} else {
		content = (
			<div
				className={
					"flex flex-col gap-8 p-4 w-full border-border-gray rounded-lg shadow-soft "
					+ "bg-white overflow-x-hidden text-text-primary font-normal text-lg"
				}
			>
				<SettingsAccount />
			</div>
		)
	}

	return (
		<div className="flex flex-col gap-9 p-4 bg-background w-full">
			{pageTitle}
			{content}
		</div>
	)
}

export default SettingsPage
