import { type ReactNode, useEffect } from "react"
import { useLocation } from "react-router"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import {
	setIsOpenModal,
	setProtectedAuthDismissedFor,
	setProtectedRoutePendingKey,
} from "@/features/auth/model/slice"
import { GuestProtectedFallback } from "./GuestProtectedFallback"

interface ProtectedRouteProps {
	children: ReactNode
	fallback?: ReactNode
}

export const ProtectedRoute = ({
	children,
	fallback,
}: ProtectedRouteProps) => {
	const dispatch = useAppDispatch()
	const isAuth = useAppSelector((state) => state.auth.isAuth)
	// While the initial GET /users/me bootstrap check is in flight we don't
	// yet know if the session cookie is valid - don't treat the user as a
	// guest yet (no login-modal flash, no redirect).
	const isBootstrapping = useAppSelector((state) => state.auth.isBootstrapping)
	const protectedAuthDismissedFor = useAppSelector((state) => state.auth.protectedAuthDismissedFor)
	const location = useLocation()
	const locationKey = `${location.pathname}${location.search}`
	const isDismissed = protectedAuthDismissedFor === locationKey

	useEffect(() => {
		if (isBootstrapping) {
			return
		}

		if (isAuth) {
			dispatch(setProtectedRoutePendingKey(null))
			dispatch(setProtectedAuthDismissedFor(null))
			return
		}

		if (isDismissed) {
			dispatch(setProtectedRoutePendingKey(null))
			return
		}

		dispatch(setProtectedRoutePendingKey(locationKey))
		dispatch(setIsOpenModal(true))

		return () => {
			dispatch(setProtectedRoutePendingKey(null))
		}
	}, [dispatch, isAuth, isBootstrapping, isDismissed, locationKey])

	if (isBootstrapping) {
		return null
	}

	if (!isAuth) {
		if (fallback) {
			return fallback
		}

		if (isDismissed) {
			return (
				<GuestProtectedFallback
					onSignIn={() => {
						dispatch(setProtectedAuthDismissedFor(null))
						dispatch(setProtectedRoutePendingKey(locationKey))
						dispatch(setIsOpenModal(true))
					}}
				/>
			)
		}

		return null
	}

	return children
}