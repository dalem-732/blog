import { Footer } from "@/widgets/footer/Footer"
import { Header } from "@/widgets/header/Header"
import { SidebarMenu } from "@/widgets/sidebar/SidebarMenu"
import { Outlet } from "react-router"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { useEffect, useState } from "react"
import { bootstrapSession } from "@/features/auth/model/actions"
import { loadSidebarCollapsed, saveSidebarCollapsed } from "@/widgets/sidebar/storage"
import { ServerErrorState } from "@/shared/server-error"
import { ToastContainer } from "@/shared/toast"

const HomeLayout = () => {
	const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => loadSidebarCollapsed())
	const dispatch = useAppDispatch()
	const { active: globalServerErrorActive } = useAppSelector((state) => state.globalServerError)

	// Restores the session from the HttpOnly cookie on app start / F5.
	// isAuth is only ever set to true after this call succeeds - never
	// optimistically from anything stored client-side.
	useEffect(() => {
		dispatch(bootstrapSession())
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [])

	const handleSidebarCollapseToggle = () => {
		setIsSidebarCollapsed((prev) => {
			const next = !prev
			saveSidebarCollapsed(next)
			return next
		})
	}

	return (
		<div className="flex flex-col min-h-screen">
			<ToastContainer />
			<Header onSidebarCollapseToggle={handleSidebarCollapseToggle} />
			<div className="flex flex-1 grow">
				<SidebarMenu isCollapsed={isSidebarCollapsed} />
				<div className="flex flex-col flex-1 min-w-0 bg-background">
					<main className="flex-1 min-w-0">
						{globalServerErrorActive
							? (
								<div className="w-full p-6">
									<ServerErrorState />
								</div>
							)
							: (
								<Outlet />
							)}
					</main>
					<Footer />
				</div>
			</div>
		</div>
	)
}

export default HomeLayout