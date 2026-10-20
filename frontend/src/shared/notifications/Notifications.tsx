import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { fetchInbox, markAllRead, markSingleRead } from "@/entities/notification"
import type { NotificationItem } from "@/entities/notification" 
import { Link } from "react-router"
import { Button } from "@/shared/button"
import { showToast } from "@/shared/toast"

interface NotificationsProps {
	onClose: () => void
}

export const Notifications = ({ onClose }: NotificationsProps) => {
	const dispatch = useAppDispatch()
	const { items, unreadCount, isLoading, error } = useAppSelector(
		(state) => state.notification,
	)

	const handleMarkAllRead = async () => {
		const result = await dispatch(markAllRead())
		if (markAllRead.rejected.match(result)) {
			const message = typeof result.payload === "string"
				? result.payload
				: "Failed to mark all as read."
			showToast(message)
		}
	}

	const handleItemClick = (item: NotificationItem) => {
		if (!item.is_read) {
			dispatch(markSingleRead(item.id))
		}
		onClose()
	}

	const getItemAriaLabel = (item: NotificationItem) => (
		item.is_read ? item.title : `${item.title}, unread`
	)

	const renderContent = () => {
		if (isLoading && items.length === 0) {
			return (
				<output className="block text-sm text-text-secondary py-4 text-center">
					Loading…
				</output>
			)
		}
		if (error) {
			return (
				<div className="text-sm text-red-600 py-4 text-center" role="alert">
					{error}
					<button
						type="button"
						onClick={() => dispatch(fetchInbox())}
						className="block mx-auto mt-2 text-brand hover:underline"
					>
						Try again
					</button>
				</div>
			)
		}
		if (items.length === 0) {
			return (
				<div className="text-sm text-text-secondary py-4 text-center">
					No notifications yet
				</div>
			)
		}
		return (
			<>
				<ul className="flex flex-col gap-2 max-h-80 overflow-y-auto" aria-label="Notification list">
					{items.map((item: NotificationItem) => (  
						<li key={item.id}>
							<Link
								to={item.url}
								onClick={() => handleItemClick(item)}
								aria-label={getItemAriaLabel(item)}
								className={
									"block rounded-md px-3 py-2 hover:bg-gray-50 transition-colors "
									+ (item.is_read ? "opacity-70" : "bg-background")
								}
							>
								<p className="font-family text-sm text-text-primary">{item.title}</p>
								{item.body && (
									<p className="font-family text-sm text-text-secondary truncate">
										{item.body}
									</p>
								)}
								<time
									className="text-xs text-text-secondary"
									dateTime={item.created_at}
								>
									{new Date(item.created_at).toLocaleString()}
								</time>
							</Link>
						</li>
					))}
				</ul>
				{unreadCount > 0 && (
					<div className="self-end mt-2">
						<Button size="big" onClick={handleMarkAllRead}>
							Mark all as read
						</Button>
					</div>
				)}
			</>
		)
	}

	return (
		<section
			className={
				"absolute z-50 top-11 right-0 w-[320px] rounded-lg border border-border-gray "
				+ "bg-white shadow-soft p-4"
			}
			aria-label="Notifications panel"
		>
			<div className="flex flex-col gap-3">
				<h3 className="font-secondary text-lg text-text-primary" id="notifications-panel-title">
					Notifications
				</h3>
				{renderContent()}
			</div>
		</section>
	)
}