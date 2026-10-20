// src/pages/chat-preview-page/ChatPreviewPage.tsx
import { LiveChat } from "@/features/live-chat"
import { useNavigate, useSearchParams } from "react-router"

const ChatPreviewPage = () => {
	const navigate = useNavigate()
	const [searchParams] = useSearchParams()
	const postIdFromQuery = searchParams.get("postId")
	const postId = postIdFromQuery || import.meta.env.VITE_DEV_CHAT_POST_ID

	if (!postId) {
		return (
			<div className="w-full rounded-r-lg rounded-b-lg bg-white p-4 text-text-primary">
				<p className="text-sm">
					Set <code>VITE_DEV_CHAT_POST_ID</code> in <code>frontend/.env</code> or open{" "}
					<code>/chat-preview?postId=YOUR_POST_ID</code>.
				</p>
			</div>
		)
	}

	return (
		<div className="w-full h-[665px] max-h-[90vh]">
			<LiveChat postId={postId} onClose={() => navigate(-1)} />
		</div>
	)
}

export default ChatPreviewPage
