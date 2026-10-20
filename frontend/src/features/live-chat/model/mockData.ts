import avatar from "@/assets/images/profile.png"
import type { ChatMessage } from "@/entities/user-chat"

const sampleText
	= "This post really resonates with me! I've been working on building better habits."

export const mockChatMessages: ChatMessage[] = [
	{
		id: "mock-1",
		authorId: "user-other",
		authorName: "Name name",
		authorAvatar: avatar,
		text: sampleText,
		timestamp: new Date("2025-12-15T19:03:00").getTime(),
		reactions: { "👍": ["user-other"], "❤️": ["user-other"] },
	},
	{
		id: "mock-2",
		authorId: "user-self",
		authorName: "You",
		authorAvatar: avatar,
		text: sampleText,
		timestamp: new Date("2025-12-15T19:05:00").getTime(),
		reactions: { "👍": ["user-self"], "❤️": ["user-self"] },
	},
]
