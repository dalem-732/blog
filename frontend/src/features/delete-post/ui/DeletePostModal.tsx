import { useEffect, useState } from "react"
import { Button } from "@/shared/button"
import DeletePostButton from "./DeletePostButton"
import type { IPostShort } from "@/entities/post"

interface IDeletePostModal {
	close: () => void
	post: IPostShort
	onDeleteSuccess?: () => void
}

export const DeletePostModal = ({ close, post, onDeleteSuccess }: IDeletePostModal) => {
	const [error, setError] = useState<string | null>(null)

	useEffect(() => {
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				close()
			}
		}

		globalThis.addEventListener("keydown", handleKeyDown)
		return () => {
			globalThis.removeEventListener("keydown", handleKeyDown)
		}
	}, [close])

	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center">
			{/* Затемняющий слой (Backdrop) */}
			<button
				type="button"
				className="absolute inset-0 bg-[#A9A9A9CC] flex items-center justify-center"
				onClick={close}
				aria-label="Close modal"
			/>
			<dialog
				open
				className="relative w-120 bg-white p-14 rounded-[20px] "
				aria-label="Delete post confirmation"
			>
				<button
					type="button"
					onClick={close}
					className="absolute top-1 right-4 text-4xl cursor-pointer"
					aria-label="Close modal"
				>
					×
				</button>
				<div className="flex flex-col items-center gap-3">
					<div>Are you sure you want to delete this post?</div>
					<div>This action cannot be undone.</div>
					<div className="flex flex-wrap justify-center gap-3">
						<Button onClick={close} variant="primary">Cancel</Button>
						<DeletePostButton post={post} onClose={close} onError={setError} onSuccess={onDeleteSuccess} />
					</div>
					{error && <div className="text-red-600 mt-3">{error}</div>}
				</div>
			</dialog>
		</div>
	)
}

export default DeletePostModal
