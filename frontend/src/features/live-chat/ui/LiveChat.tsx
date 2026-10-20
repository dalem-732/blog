// src/features/live-chat/ui/LiveChat.tsx
import { useState, useRef, useEffect, useCallback, type SyntheticEvent, type KeyboardEvent } from "react"
import { useUserChat, CHAT_ERROR_MESSAGES } from "@/entities/user-chat"
import { isAdmin } from "@/entities/user"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { setIsOpenModal } from "@/features/auth/model/slice"
import { ChatMessage } from "./ChatMessage"
import { mockChatMessages } from "../model/mockData"
import { SendIcon, CloseIcon, ScrollDownIcon } from "@/assets/icons"

const useChatMock = import.meta.env.VITE_USE_CHAT_MOCK === "true"

const liveChatShellClassName = (
	"flex flex-col w-full h-full min-h-0 bg-white border border-border-profile "
  + "shadow-lg overflow-hidden rounded-t-2xl md:rounded-[6px]"
)

export type LiveChatControls = ReturnType<typeof useUserChat>

interface LiveChatPanelProps {
	postId: string
	onClose?: () => void
	chat: LiveChatControls
}

export interface LiveChatProps {
	postId: string
	onClose?: () => void
}

export const LiveChatPanel = ({ onClose, chat }: LiveChatPanelProps) => {
	const [inputValue, setInputValue] = useState("")
	const dispatch = useAppDispatch()
	const { isAuth } = useAppSelector((state) => state.auth)
	const currentUser = useAppSelector((state) => state.user.user)
	const currentUserId = currentUser?.id ?? null
	const userIsAdmin = isAdmin(currentUser)

	const {
		messages,
		status,
		isReconnecting,
		hasHistory,
		historyError,
		error,
		clearError,
		sendMessage,
		sendReaction,
		sendDelete,
		retryConnect,
		offlineQueue,
	} = chat

	const isInputEmpty = inputValue.trim().length === 0
	const isSendDisabled = isInputEmpty || !isAuth
	const isInputDisabled = !isAuth

	const messagesContainerRef = useRef<HTMLDivElement>(null)
	const messagesEndRef = useRef<HTMLDivElement>(null)

	const scrollToLatest = useCallback((behavior: ScrollBehavior = "smooth") => {
		const container = messagesContainerRef.current
		if (!container) return
		container.scrollTo({ top: container.scrollHeight, behavior })
	}, [])

	useEffect(() => {
		scrollToLatest()
	}, [messages, scrollToLatest])

	const openLoginModal = () => dispatch(setIsOpenModal(true))

	const handleSend = (e?: SyntheticEvent) => {
		e?.preventDefault()
		if (!isAuth) {
			openLoginModal()
			return
		}
		if (isSendDisabled) return
		const sent = sendMessage(inputValue)
		if (sent) {
			setInputValue("")
		}
	}

	const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
		if (e.key === "Enter" && !e.shiftKey) {
			e.preventDefault()
			handleSend()
		}
	}

	const handleReact = (messageId: string, emoji: string) => {
		if (!isAuth) {
			openLoginModal()
			return
		}
		sendReaction(messageId, emoji)
	}

	const handleScrollToLatest = () => {
		scrollToLatest()
	}

	// Скелетон — только пока истории ещё нет (первое подключение).
	// При reconnect (status === "connecting" с уже загруженной историей)
	// не прячем сообщения и баннеры #129 за скелетоном.
	// Вторая часть (connected && !hasHistory) остаётся — без неё после
	// подключения мелькает пустой "No messages yet" до прихода истории.
	const isChatLoading
		= (status === "connecting" && !hasHistory && !historyError)
		|| (status === "connected" && !hasHistory && !historyError)

	if (isChatLoading) {
		return (
			<div className={`${liveChatShellClassName} animate-pulse`}>
				<div className="hidden md:flex items-center justify-between px-4 pt-4 pb-2 shrink-0">
					<div className="h-7 w-28 bg-dividing-line rounded" />
					{onClose && <div className="h-6 w-6 bg-dividing-line rounded" />}
				</div>
				<div className="flex md:hidden items-center justify-between shrink-0 
        border-b border-dividing-line px-4 py-4"
				>
					<div className="h-8 w-8 bg-dividing-line rounded" />
					<div className="h-4 w-24 bg-dividing-line rounded" />
					<div className="h-8 w-8 bg-dividing-line rounded" />
				</div>
				<div className="flex-1 p-4 flex flex-col gap-4 min-h-0">
					{[0, 1, 2, 3].map((i) => (
						<div key={i} className={`flex ${i % 2 === 0 ? "justify-start" : "justify-end"}`}>
							<div className="h-10 bg-dividing-line rounded-2xl"
								style={{ width: `${45 + (i % 3) * 12}%` }}
							/>
						</div>
					))}
				</div>
				<div className="border-t border-dividing-line px-4 pb-4 pt-3 shrink-0">
					<div className="h-[114px] md:h-11 w-full bg-dividing-line rounded-2xl md:rounded-lg" />
				</div>
			</div>
		)
	}

	if (historyError) {
		return (
			<div className={`${liveChatShellClassName} justify-center items-center p-8 text-center`}>
				<p className="text-red-600 mb-4">{historyError}</p>
				<button
					type="button"
					onClick={retryConnect}
					className="px-4 py-2 bg-brand text-white rounded hover:bg-background-button-hover"
				>
					Try again
				</button>
			</div>
		)
	}

	if (status === "error" && !hasHistory) {
		return (
			<div className={`${liveChatShellClassName} justify-center items-center p-8 text-center`}>
				<p className="text-red-600 mb-4">{CHAT_ERROR_MESSAGES.LOAD_HISTORY_FAILED}</p>
				<button
					type="button"
					onClick={retryConnect}
					className="px-4 py-2 bg-brand text-white rounded hover:bg-background-button-hover"
				>
					Try again
				</button>
			</div>
		)
	}

	const showDisconnectedBanner = (status === "disconnected" || status === "error") && !isReconnecting && !historyError
	const showReconnectingBanner = isReconnecting

	return (
		<div className={liveChatShellClassName}>
			<div data-testid="chat-status" style={{ display: "none" }}>{status}</div>

			<div className="hidden md:flex items-center justify-between px-4 pt-4 pb-2 shrink-0">
				<h3 className="text-[18px] leading-[28px] font-normal text-text-primary">Live Chat</h3>
				{onClose && (
					<button
						type="button"
						onClick={onClose}
						className="w-6 h-6 flex items-center justify-center shrink-0 text-text-secondary 
            hover:text-text-primary transition-colors"
						aria-label="Close chat"
					>
						<CloseIcon />
					</button>
				)}
			</div>

			{onClose && (
				<div className="flex md:hidden items-center justify-between shrink-0 border-b 
        border-dividing-line" style={{ padding: "16px 11px 25px" }}
				>
					<button
						type="button"
						onClick={onClose}
						className="w-8 h-8 flex items-center justify-center shrink-0 text-text-primary"
						aria-label="Back"
					>
						<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" viewBox="0 0 24 24">
							<path stroke="#000" strokeLinecap="round" strokeLinejoin="round"
								strokeWidth="2" d="m15 6-6 6 6 6"
							/>
						</svg>
					</button>
					<span className="text-[13px] leading-none font-bold 
          text-text-primary truncate mx-2"
					>Live Chat</span>
					<button
						type="button"
						onClick={onClose}
						className="w-8 h-8 flex items-center justify-center shrink-0"
						aria-label="Close chat"
					>
						<CloseIcon />
					</button>
				</div>
			)}

			{!onClose && (
				<div className="flex md:hidden items-center shrink-0 border-b 
        border-dividing-line px-4" style={{ paddingTop: 16, paddingBottom: 16 }}
				>
					<h3 className="text-[13px] leading-none font-bold text-text-primary">Live Chat</h3>
				</div>
			)}

			<div className="hidden md:flex justify-center shrink-0 px-4">
				<div className="w-full h-px bg-dividing-line" />
			</div>

			<div className="flex md:hidden w-full shrink-0">
				<button
					type="button"
					onClick={handleScrollToLatest}
					className="flex items-center gap-4 text-[13px] leading-none font-bold
           text-text-primary hover:opacity-80 transition-opacity"
					style={{ padding: "12px 0 34px 11px" }}
				>
					<span>Scroll to Latest</span>
					<ScrollDownIcon />
				</button>
			</div>

			{showDisconnectedBanner && (
				<div className="px-4 py-2 bg-yellow-50 border-b border-yellow-200 text-sm text-yellow-800 shrink-0">
					{CHAT_ERROR_MESSAGES.CONNECTION_LOST}
				</div>
			)}

			{showReconnectingBanner && (
				<div className="px-4 py-2 bg-blue-50 border-b border-blue-200 text-sm text-blue-800 shrink-0">
					{CHAT_ERROR_MESSAGES.RECONNECTING}
				</div>
			)}

			<div
				ref={messagesContainerRef}
				className="flex flex-col gap-4 p-4 overflow-y-auto flex-1 min-h-0 overscroll-contain"
			>
				{messages.length === 0 && (
					<div className="text-center text-text-secondary text-sm py-8">
						No messages yet. Be the first to comment!
					</div>
				)}
				{messages.map((msg) => {
					const queued = offlineQueue.find((q) => q.id === msg.id)
					const status = queued?.status || msg.status || "sent"
					const errorMsg = queued?.error || msg.error
					return (
						<ChatMessage
							key={msg.id}
							message={msg}
							isOwn={!!currentUserId && msg.authorId === currentUserId}
							canDelete={isAuth && (msg.authorId === currentUserId || userIsAdmin)}
							onReact={handleReact}
							onDelete={sendDelete}
							status={status}
							error={errorMsg}
						/>
					)
				})}
				<div ref={messagesEndRef} aria-hidden="true" />
			</div>

			{error && (
				<p className="px-4 pb-2 text-xs text-red-600 shrink-0" role="alert">
					{error}
				</p>
			)}

			{isAuth
				? (
					<div className="relative flex items-center gap-2 shrink-0 md:pt-3.5 md:border-t
           md:border-dividing-line px-4 pb-4 pt-3"
					>
						<form onSubmit={handleSend} className="flex items-center gap-2 w-full min-w-0">
							<div className="flex md:hidden flex-1 relative min-w-0 w-full">
								<textarea
									name="chat-message"
									value={inputValue}
									onChange={(e) => {
										setInputValue(e.target.value)
										if (error) clearError()
									}}
									onKeyDown={handleInputKeyDown}
									disabled={isInputDisabled}
									placeholder="Write a message..."
									className="w-full h-[114px] min-w-0 text-sm bg-transparent border 
                  border-border-profile rounded-2xl px-4 py-3 outline-none 
                  focus:border-background-button-hover transition-colors placeholder:text-text-secondary
                   resize-none align-top disabled:opacity-60 disabled:cursor-not-allowed"
								/>
								<button
									type="submit"
									disabled={isSendDisabled}
									className="absolute bottom-4 right-4 w-9 h-9 rounded-full flex items-center 
                  justify-center shrink-0 transition-colors bg-brand hover:bg-background-button-hover
                   disabled:bg-background-noactive-button disabled:cursor-not-allowed"
									aria-label="Send message"
								>
									<SendIcon />
								</button>
							</div>

							<div className="hidden md:flex items-center flex-1 relative min-w-0">
								<input
									type="text"
									name="chat-message"
									value={inputValue}
									onChange={(e) => {
										setInputValue(e.target.value)
										if (error) clearError()
									}}
									onKeyDown={handleInputKeyDown}
									disabled={isInputDisabled}
									placeholder="Write a message"
									className="flex-1 h-11 min-w-0 text-sm bg-transparent border 
                  border-border-profile rounded-lg pl-4 pr-14 py-2 outline-none 
                  focus:border-background-button-hover transition-colors 
                  placeholder:text-text-secondary w-full disabled:opacity-60 disabled:cursor-not-allowed"
								/>
								{/*
									Кнопка/иконка эмодзи рядом с полем отправки сообщения.
									Скрыта, т.к. нет реализации выбора и отправки эмодзи (только статичная иконка без логики).
									Раскомментировать после реализации выбора и отправки эмодзи.
								*/}
								{/* <span className="absolute right-4 top-1/2 -translate-y-1/2
                 pointer-events-none" aria-hidden="true"
								>
									<SmileIcon />
								</span> */}
							</div>

							<button
								type="submit"
								disabled={isSendDisabled}
								className="hidden md:flex w-[42px] h-11 rounded-lg items-center 
                justify-center shrink-0 transition-colors bg-brand 
                hover:bg-background-button-hover disabled:bg-background-noactive-button
                 disabled:cursor-not-allowed"
								aria-label="Send message"
							>
								<SendIcon />
							</button>
						</form>
					</div>
				)
				: (
					<div className="relative flex items-center gap-2 shrink-0 md:pt-3.5 
          md:border-t md:border-dividing-line px-4 pb-4 pt-3"
					>
						<div className="flex md:hidden flex-1 relative min-w-0 w-full">
							<textarea
								readOnly
								onClick={openLoginModal}
								onFocus={openLoginModal}
								data-testid="guest-chat-signin-trigger"
								aria-label="Sign in to join the chat"
								placeholder="Write a message..."
								className="w-full h-[114px] min-w-0 text-sm bg-transparent
                 border border-border-profile rounded-2xl px-4 py-3 outline-none
                  placeholder:text-text-secondary resize-none align-top cursor-pointer"
							/>
							<button
								type="button"
								disabled
								className="absolute bottom-4 right-4 w-9 h-9 rounded-full
                 flex items-center justify-center shrink-0 bg-[#d9d9d9] cursor-not-allowed"
								aria-label="Send message"
							>
								<SendIcon />
							</button>
						</div>

						<div className="hidden md:flex items-center flex-1 relative min-w-0">
							<input
								type="text"
								readOnly
								onClick={openLoginModal}
								onFocus={openLoginModal}
								data-testid="guest-chat-signin-trigger"
								aria-label="Sign in to join the chat"
								placeholder="Write a message..."
								className="flex-1 h-11 min-w-0 text-sm bg-transparent 
                border border-border-profile rounded-lg pl-4 pr-14 py-2 
                outline-none placeholder:text-text-secondary w-full cursor-pointer"
							/>
							{/*
								Кнопка/иконка эмодзи рядом с полем отправки сообщения.
								Скрыта, т.к. нет реализации выбора и отправки эмодзи (только статичная иконка без логики).
								Раскомментировать после реализации выбора и отправки эмодзи.
							*/}
							{/* <span className="absolute right-4 top-1/2 -translate-y-1/2
               pointer-events-none" aria-hidden="true"
							>
								<SmileIcon />
							</span> */}
						</div>

						<button
							type="button"
							disabled
							className="hidden md:flex w-[42px] h-11 rounded-lg items-center
               justify-center shrink-0 bg-background-noactive-button cursor-not-allowed"
							aria-label="Send message"
						>
							<SendIcon />
						</button>
					</div>
				)}
		</div>
	)
}

export const LiveChat = ({ postId, onClose }: LiveChatProps) => {
	const { isAuth } = useAppSelector((state) => state.auth)
	const currentUser = useAppSelector((state) => state.user.user)
	const chat = useUserChat({
		postId,
		isAuth,
		currentUserId: currentUser?.id ?? null,
		currentUsername: currentUser?.username ?? null,
		currentUserAvatar: currentUser?.avatar_url ?? null,
		useMock: useChatMock,
		mockSeed: mockChatMessages,
	})

	return <LiveChatPanel postId={postId} onClose={onClose} chat={chat} />
}