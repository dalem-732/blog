// src/features/live-chat/ui/ChatMessage.tsx
import { useState } from "react"
import type { ChatMessage as ChatMessageType, MessageStatus } from "@/entities/user-chat"
import { TrashIcon } from "@/assets/icons"
import { SmileIcon } from "@/assets/icons"
import { EMOJI_PICKER } from "../model/constants"

type Props = {
	message: ChatMessageType
	isOwn: boolean
	canDelete?: boolean
	onReact: (messageId: string, emoji: string) => void
	onDelete?: (messageId: string) => void
	status?: MessageStatus
	error?: string
}

const DELETE_CONFIRM_TEXT = "Are you sure you want to delete this message? This cannot be undone."

const EmojiPickerButton = ({ onClick }: { onClick: () => void }) => (
	<button
		type="button"
		onClick={onClick}
		className="rounded-lg flex items-center justify-center shrink-0 hover:bg-gray-100 transition-colors"
		aria-label="Add reaction"
	>
		<SmileIcon />
	</button>
)

const EmojiPickerPopover = ({ onPick }: { onPick: (emoji: string) => void }) => (
	<div className="absolute bottom-9 left-0 flex gap-1 bg-white border 
    border-border-profile rounded-2xl px-2 py-1 shadow-md z-10"
	>
		{EMOJI_PICKER.map((emoji) => (
			<button
				key={emoji}
				type="button"
				onClick={() => onPick(emoji)}
				className="text-lg hover:scale-125 transition-transform"
			>
				{emoji}
			</button>
		))}
	</div>
)

export const ChatMessage = ({
	message,
	isOwn,
	canDelete = false,
	onReact,
	onDelete,
	status = "sent",
	error
}: Props) => {
	const [showPicker, setShowPicker] = useState(false)
	const reactionEntries = Object.entries(message.reactions ?? {})

	const handleDelete = () => {
		if (!onDelete) return
		if (globalThis.confirm(DELETE_CONFIRM_TEXT)) {
			onDelete(message.id)
		}
	}

	const handlePickEmoji = (emoji: string) => {
		onReact(message.id, emoji)
		setShowPicker(false)
	}

	const date = new Date(message.timestamp)
	const formattedDate
		= `${date.toLocaleString("en-US", { month: "long", day: "numeric", year: "numeric" })} `
        + `at ${date.toLocaleString("en-US", { hour: "numeric", minute: "2-digit" })}`

	const statusStyles = {
		sent: "opacity-100",
		pending: "opacity-60",
		failed: "opacity-70 border-l-2 border-red-500 pl-2",
	}

	return (
		<div className={`flex gap-2.5 items-start w-full min-w-0 ${statusStyles[status]}`}>
			{message.authorAvatar
				? (
					<img
						src={message.authorAvatar}
						alt={message.authorName}
						className="w-10 h-10 rounded-full object-cover shrink-0"
					/>
				)
				: (
					<div className="w-10 h-10 rounded-full bg-brand/20
                 flex items-center justify-center text-brand font-bold text-sm shrink-0"
					>
						{message.authorName?.[0]?.toUpperCase() || "?"}
					</div>
				)}

			<div className="flex flex-col gap-2 flex-1 min-w-0">
				<div className="flex items-center gap-2 min-w-0">
					<span className={`text-[16px] truncate ${isOwn ? "text-chat-own-author" : "text-text-primary"}`}>
						{message.authorName}
					</span>

					{status === "pending" && (
						<span className="text-xs text-text-secondary italic">(queued)</span>
					)}
					{status === "failed" && (
						<span className="text-xs text-red-600 font-semibold">(failed)</span>
					)}

					{canDelete && (
						<button
							type="button"
							onClick={handleDelete}
							className="ml-auto text-text-secondary hover:text-red-600 transition-colors shrink-0"
							aria-label="Delete message"
						>
							<TrashIcon width={16} height={16} />
						</button>
					)}
				</div>

				<p className="text-[16px] md:text-[18px] text-text-primary 
                leading-[28px] w-full max-w-[277px] md:max-w-[356px] break-words"
				>
					{message.text}
				</p>

				{status === "failed" && error && (
					<p className="text-xs text-red-600">{error}</p>
				)}

				<span className="text-[14px] text-text-secondary leading-5 shrink-0">{formattedDate}</span>

				<div className="flex items-center gap-2 flex-wrap">
					{reactionEntries.map(([emoji, userIds]) => (
						<button
							key={emoji}
							type="button"
							onClick={() => !isOwn && onReact(message.id, emoji)}
							disabled={isOwn}
							className={`flex items-center gap-1 border 
                            border-border-profile rounded-[15px] px-2 py-0.5 text-xs 
                            hover:bg-gray-50 transition-colors w-[46px] h-8 justify-center shrink-0 
                            ${isOwn ? "cursor-default opacity-70" : ""}`}
						>
							<span>{emoji}</span>
							<span className="text-text-secondary">{userIds.length}</span>
						</button>
					))}

					{!isOwn && (
						<div className="relative">
							<div className="w-8 h-7 md:w-6 md:h-6">
								<EmojiPickerButton onClick={() => setShowPicker((v) => !v)} />
							</div>
							{showPicker && <EmojiPickerPopover onPick={handlePickEmoji} />}
						</div>
					)}
				</div>
			</div>
		</div>
	)
}