import { useEffect, type MouseEvent } from "react"
import { AddToSavedIcon, LikeIcon } from "@/assets/icons"
import { PostRichContent } from "@/entities/post/ui/PostRichContent"
import { useAppSelector } from "@/hooks/redux"
import profile from "@/assets/images/profile.png"

interface PostPublicationPreviewModalProps {
	close: () => void
	title: string
	content: string
	image_urls: string[]
}

export const PostPublicationPreviewModal = ({
	close,
	title,
	content,
	image_urls,
}: PostPublicationPreviewModalProps) => {
	const currentUser = useAppSelector((state) => state.user.user)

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

	const handleHashtagClickCapture = (event: MouseEvent<HTMLElement>) => {
		const target = event.target
		if (!(target instanceof Element)) {
			return
		}

		const link = target.closest("a[href^='/?search=']")
		if (!link) {
			return
		}

		event.preventDefault()
		const href = link.getAttribute("href")
		if (href) {
			window.open(href, "_blank", "noopener,noreferrer")
		}
	}

	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center p-4">
			<button
				type="button"
				data-testid="post-preview-modal-backdrop"
				className="absolute inset-0 border-0 bg-[#A9A9A9CC] p-0 cursor-default"
				onClick={close}
				aria-label="Close preview"
			/>
			<div className="relative z-10 w-full max-w-150">
				<button
					type="button"
					data-testid="post-preview-close"
					onClick={close}
					className={
						"absolute -top-11 right-0 border-0 bg-transparent p-0 "
						+ "text-4xl leading-none text-white cursor-pointer"
					}
					aria-label="Close preview"
				>
					×
				</button>
				<dialog
					open
					data-testid="post-preview-modal"
					className="relative w-full max-h-[90vh] overflow-y-auto bg-white p-4 rounded-[20px]"
					aria-label="Post preview"
				>
					<article className="flex flex-col gap-4" onClickCapture={handleHashtagClickCapture}>
						<div className="flex justify-between">
							<div className="flex items-center gap-3">
								<div className="w-12.5 h-12.5 rounded-full overflow-hidden">
									<img
										className="w-full h-full object-cover"
										src={currentUser?.avatar_url || profile}
										alt="Avatar"
									/>
								</div>
								<div className="font-family">
									<p className="text-text-primary text-sm md:text-tablet-small xl:text-tablet-medium">
										{currentUser?.username}
									</p>
								</div>
							</div>
							<div className="flex gap-3 items-center text-text-primary">
								<LikeIcon />
								<AddToSavedIcon />
							</div>
						</div>
						<div className="w-full bg-dividing-line rounded-sm h-px" />

						<div className="flex flex-col gap-3">
							<h2
								className={
									"break-words font-secondary text-2xl/tight text-text-primary "
									+ "md:text-3xl xl:text-4xl"
								}
							>
								{title}
							</h2>

							{image_urls.length > 0 && (
								<div className="flex flex-col gap-3">
									{image_urls.map((url, index) => (
										<img
											key={`${url.slice(0, 32)}-${index}`}
											src={url}
											alt={image_urls.length > 1 ? `${title} ${index + 1}` : title}
											className="w-full rounded-lg object-cover"
										/>
									))}
								</div>
							)}

							<PostRichContent content={content} />
						</div>
					</article>
				</dialog>
			</div>
		</div>
	)
}

export default PostPublicationPreviewModal
