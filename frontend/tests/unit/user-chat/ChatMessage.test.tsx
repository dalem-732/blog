// tests/unit/user-chat/ChatMessage.test.tsx
import React from "react"
import { describe, it, expect, vi, afterEach } from "vitest"
import { render, screen, fireEvent, cleanup } from "@testing-library/react"
import { ChatMessage } from "@/features/live-chat/ui/ChatMessage"
import type { ChatMessage as ChatMessageType } from "@/entities/user-chat"

afterEach(cleanup)

const baseMessage: ChatMessageType = {
	id: "msg-1",
	authorId: "user-1",
	authorName: "Alice",
	text: "Hello world",
	timestamp: Date.now(),
	reactions: { "👍": ["user-2"], "❤️": ["user-3", "user-4"] },
}

describe("ChatMessage – reaction restrictions", () => {
	it("does not show 'Add reaction' button for own messages", () => {
		render(<ChatMessage message={baseMessage} isOwn={true} onReact={vi.fn()} />)
		expect(screen.queryByLabelText("Add reaction")).not.toBeInTheDocument()
	})

	it("shows 'Add reaction' button for other users' messages", () => {
		render(<ChatMessage message={baseMessage} isOwn={false} onReact={vi.fn()} />)
		expect(screen.getByLabelText("Add reaction")).toBeInTheDocument()
	})

	it("click on existing reaction does nothing for own messages", () => {
		const onReact = vi.fn()
		render(<ChatMessage message={baseMessage} isOwn={true} onReact={onReact} />)
		const reactionButton = screen.getByText("👍").closest("button")
		expect(reactionButton).toBeInTheDocument()
		fireEvent.click(reactionButton!)
		expect(onReact).not.toHaveBeenCalled()
	})

	it("click on existing reaction toggles reaction for other users' messages", () => {
		const onReact = vi.fn()
		render(<ChatMessage message={baseMessage} isOwn={false} onReact={onReact} />)
		const reactionButton = screen.getByText("👍").closest("button")
		expect(reactionButton).toBeInTheDocument()
		fireEvent.click(reactionButton!)
		expect(onReact).toHaveBeenCalledWith(baseMessage.id, "👍")
	})

	it("click on emoji picker adds reaction for other users' messages", () => {
		const onReact = vi.fn()
		render(<ChatMessage message={baseMessage} isOwn={false} onReact={onReact} />)
		const addButton = screen.getByLabelText("Add reaction")
		fireEvent.click(addButton)
		const emojiButton = screen.getByText("😂")
		fireEvent.click(emojiButton)
		expect(onReact).toHaveBeenCalledWith(baseMessage.id, "😂")
	})

	it("for own messages, reaction chips have disabled state and cursor-default", () => {
		render(<ChatMessage message={baseMessage} isOwn={true} onReact={vi.fn()} />)
		const reactionButton = screen.getByText("👍").closest("button")
		expect(reactionButton).toBeDisabled()
		expect(reactionButton).toHaveClass("cursor-default")
	})
})