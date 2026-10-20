// src/widgets/post-form/PostForm.tsx
import { Input } from "@/shared/input"
import { Controller, useForm, useWatch } from "react-hook-form"
import type { IPostForm } from "./model/type"
import type { IPostFull, IPostShort } from "@/entities/post"
import { CloseIcon, Error404 as Error404Icon, UploadIcon } from "@/assets/icons"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { useEffect, useMemo, useRef, useState } from "react"
import { createPost, fetchPostById, updatePost, savePostDraft } from "@/entities/post"
import { sanitizePostContent } from "@/entities/post/model/sanitizePostContent"
import { getSimplemdeOptions } from "./model/simplemde.options"
import { PostMarkdownEditor, type PostMarkdownEditorHandle } from "./ui/PostMarkdownEditor"
import { VALIDATE_CONTENT, VALIDATE_TITLE } from "./model/validation"
import { Button } from "@/shared/button"
import { PageTitleBar } from "@/shared/page-title-bar"
import { LoadErrorState } from "@/shared/server-error"
import { canEditPost } from "@/entities/user"
import type { IUser } from "@/entities/user/model/types"
import { PostPublicationPreviewModal } from "@/features/post-preview/ui/PostPublicationPreviewModal"
import { NavLink, useNavigate, useParams } from "react-router"
import { Spinner } from "@/shared/spinner"
// Импорты для валидации файлов
import {
	validatePostImageFile,
	readFileAsDataUrl,
} from "./model/image-validation"

const homeNavClassName
	= "rounded-md text-sm font-family transition-colors duration-400 ease-in-out "
	+ "text-text-main-button bg-background-button shadow-button cursor-pointer "
	+ "hover:bg-background-button-hover inline-flex items-center justify-center no-underline text-center"

const homeNavWrapperClassName
	= "self-center w-full max-w-[412px] "
	+ "[&_a]:!w-full [&_a]:!max-w-[412px] [&_a]:!min-h-[50px] [&_a]:!h-auto [&_a]:px-3 "
	+ "[&_a]:flex [&_a]:items-center [&_a]:justify-center"

const EMPTY_POST_FORM: IPostForm = {
	title: "",
	content: "",
	image_urls: [],
	is_published: true,
}

const isFullPost = (postItem: IPostShort | IPostFull): postItem is IPostFull =>
	"content" in postItem

const getCanEdit = (
	id: string | undefined,
	currentUser: IUser | null,
	editingPost?: IPostShort | IPostFull
) => {
	if (!id) return true
	return editingPost ? canEditPost(currentUser, editingPost) : false
}

export const PostForm = () => {
	const { id } = useParams()
	const dispatch = useAppDispatch()
	const { editPost, editPostLoading, editPostError, editPostErrorStatus } = useAppSelector(
		(state) => state.post,
	)
	const currentUser = useAppSelector((state) => state.user.user)
	const [serverError, setServerError] = useState<string | null>(null)
	const [previewData, setPreviewData] = useState<IPostForm | null>(null)
	const [formattingNotice, setFormattingNotice] = useState<string | null>(null)
	const editorRef = useRef<PostMarkdownEditorHandle>(null)
	const fileInputRef = useRef<HTMLInputElement>(null)
	const editorOptions = useMemo(() => getSimplemdeOptions(id ?? "new"), [id])

	const navigate = useNavigate()

	const resolveEditorContent = (fallback: string) =>
		editorRef.current?.getValue() ?? fallback

	const editingPost
		= id && editPost?.id === id && isFullPost(editPost) ? editPost : undefined
	const canEdit = getCanEdit(id, currentUser, editingPost)

	const {
		register,
		handleSubmit,
		reset,
		formState: { errors, isValid },
		control,
		getValues,
		setValue,
		trigger,
	} = useForm<IPostForm>({
		defaultValues: EMPTY_POST_FORM,
		mode: "onChange",
	})

	// Используем useWatch для отслеживания image_urls
	const watchedImageUrls = useWatch({
		control,
		name: "image_urls",
		defaultValue: [],
	})

	const isPublishDisabled = !canEdit || !isValid

	// Асинхронная обработка файла с валидацией
	const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0]
		if (!file) return

		setServerError(null)

		const result = await validatePostImageFile(file)
		if (!result.ok) {
			setServerError(result.message)
			e.target.value = ""
			return
		}

		try {
			const base64String = await readFileAsDataUrl(file)
			const currentUrls = getValues("image_urls") || []
			setValue("image_urls", [...currentUrls, base64String], { shouldDirty: true })
		} catch {
			setServerError("Failed to read file")
		} finally {
			e.target.value = ""
		}
	}

	const removeImage = (index: number) => {
		const currentUrls = getValues("image_urls") || []
		setValue(
			"image_urls",
			currentUrls.filter((_, imageIndex) => imageIndex !== index),
			{ shouldDirty: true },
		)
		if (fileInputRef.current) {
			fileInputRef.current.value = ""
		}
	}

	const openPreview = () => {
		const formValues = getValues()
		setPreviewData({
			...formValues,
			content: resolveEditorContent(formValues.content),
		})
	}

	useEffect(() => {
		localStorage.removeItem("smde_MyUniqueID")
		if (!id) {
			reset(EMPTY_POST_FORM)
			return
		}
		if (editingPost) {
			reset({
				title: editingPost.title,
				content: editingPost.content,
				image_urls: editingPost.image_urls ?? [],
				is_published: editingPost.is_published,
			})
			trigger()
			return
		}
		reset(EMPTY_POST_FORM)
	}, [id, editingPost, reset, trigger])

	if (id && editPostLoading && !editingPost) {
		return (
			<div className="flex items-center justify-center w-full pt-25 pb-25">
				<Spinner size={40} />
			</div>
		)
	}

	if (id && editPostError && !editingPost) {
		const isPostNotFound = editPostErrorStatus === 404 || editPostErrorStatus === 422
		if (isPostNotFound) {
			return (
				<div className="flex flex-col justify-center w-full pt-4 pb-4">
					<section className="flex flex-col justify-center max-w-[618px] self-center mb-[16px]">
						<div className="flex justify-center mb-[42px]">
							<Error404Icon />
						</div>
						<div className="flex flex-col text-center gap-[8px]">
							<h1
								className={
									"font-secondary font-normal not-italic "
									+ "text-4xl leading-[48px] tracking-normal [leading-trim:none]"
								}
							>
								<span className="block">404</span>
								<span className="block">Post not found</span>
							</h1>
							<p
								className={
									"font-family font-normal not-italic text-title-medium "
									+ "leading-title-medium tracking-normal text-center [leading-trim:none]"
								}
							>
								The post you are looking for does not exist or has been removed.
							</p>
						</div>
					</section>
					<div className={homeNavWrapperClassName}>
						<NavLink to="/" className={homeNavClassName}>
							Go to homepage
						</NavLink>
					</div>
				</div>
			)
		}
		if (editPostErrorStatus === 500) return null
		return (
			<div className="w-full pt-4 pb-4">
				<LoadErrorState
					message={editPostError}
					onRetry={() => dispatch(fetchPostById(id))}
				/>
			</div>
		)
	}

	const savePost = async (data: IPostForm) => {
		if (id) {
			await dispatch(
				updatePost({
					id: id,
					title: data.title,
					content: data.content,
					image_urls: data.image_urls,
					is_published: data.is_published,
				})
			).unwrap()
			return
		}
		await dispatch(
			createPost({
				title: data.title,
				content: data.content,
				image_urls: data.image_urls,
			})
		).unwrap()
	}

	const handleSaveDraft = async () => {
		const { title, content, image_urls } = getValues()
		if (!title.trim() || !content.trim()) {
			setServerError("Title and content are required to save a draft.")
			return
		}
		try {
			await dispatch(
				savePostDraft({
					id: id || undefined,
					title,
					content,
					image_urls,
				})
			).unwrap()
			navigate("/profile?tab=drafts")
		} catch (error) {
			setServerError(typeof error === "string" ? error : "Failed to save draft.")
		}
	}

	const onSubmit = async (data: IPostForm) => {
		setServerError(null)
		if (!canEdit || (id && !editingPost)) {
			setServerError("You are not allowed to edit this post.")
			return
		}
		const rawContent = resolveEditorContent(data.content)
		const { content: sanitizedContent, hadHtml } = sanitizePostContent(rawContent)
		if (hadHtml) {
			setValue("content", sanitizedContent)
			setFormattingNotice("Unsupported formatting was removed")
		}
		try {
			// При публикации (кнопка "Post Now") всегда устанавливаем is_published: true
			const publishData = { ...data, content: sanitizedContent, is_published: true }
			await savePost(publishData)
			if (hadHtml) await new Promise((resolve) => setTimeout(resolve, 2000))
			navigate(id ? "/profile" : "/")
		} catch (error) {
			setFormattingNotice(null)
			if (typeof error === "string") {
				setServerError(error)
				return
			}
			setServerError(id ? "Failed to save post" : "Failed to create post")
		}
	}

	const handleFormSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		const content = resolveEditorContent(getValues("content"))
		setValue("content", content, { shouldValidate: true, shouldDirty: true })
		const isContentValid = await trigger("content")
		if (!isContentValid) return
		await handleSubmit(onSubmit)(event)
	}

	const backNavButton = (
		<button type="button" onClick={() => navigate(-1)} className="cursor-pointer">
			← Back
		</button>
	)

	return (
		<div className="w-full min-w-0 max-w-full">
			{formattingNotice && (
				<output
					className={
						"fixed bottom-6 left-1/2 z-50 block -translate-x-1/2 "
						+ "rounded-lg bg-text-primary px-4 py-3 text-sm text-white shadow-soft"
					}
				>
					{formattingNotice}
				</output>
			)}
			<form className="flex flex-col gap-4" onSubmit={handleFormSubmit}>
				{serverError && <div className="text-red-600">{serverError}</div>}
				{/* Мобильная версия шапки */}
				<div className="md:hidden flex w-full min-w-0 justify-center px-1">
					<PageTitleBar
						leftContent={backNavButton}
						mainText={id ? "Edit Post" : "New Post"}
						button={(
							<Button
								variant="secondary"
								size="small"
								type="submit"
								disabled={isPublishDisabled}
							>
								Save
							</Button>
						)}
					/>
				</div>
				{/* Десктопная версия шапки */}
				<div className="hidden lg:flex">
					<PageTitleBar
						leftContent={backNavButton}
						mainText={id ? "Edit Post" : "Create New Post"}
						button={(
							<>
								<Button
									variant="secondary"
									size="small"
									styles="px-3"
									type="button"
									onClick={openPreview}
								>
									Preview
								</Button>
								<Button variant="secondary" size="default" onClick={handleSaveDraft}>
									Save Draft
								</Button>
								<Button
									variant="primary"
									type="submit"
									size="default"
									disabled={isPublishDisabled}
								>
									Post Now
								</Button>
							</>
						)}
					/>
				</div>
				{/* Планшетная версия шапки */}
				<div className="hidden md:flex lg:hidden">
					<PageTitleBar
						leftContent={backNavButton}
						mainText={id ? "Edit Post" : "Create New Post"}
						button={(
							<>
								<Button
									variant="secondary"
									size="small"
									styles="px-3"
									type="button"
									onClick={openPreview}
								>
									Preview
								</Button>
								<Button variant="secondary" size="default" onClick={handleSaveDraft}>
									Save Draft
								</Button>
								<Button
									variant="primary"
									type="submit"
									size="default"
									disabled={isPublishDisabled}
								>
									Post Now
								</Button>
							</>
						)}
					/>
				</div>

				<div className="lg:order-1">
					<div className="lg:text-[20px]">Title*</div>
					<div className="text-lg">
						<Input
							styles={`${errors.title ? "border-red-500 bg-white text-[18px]" : "text-[18px] bg-white"}`}
							{...register("title", VALIDATE_TITLE)}
							placeholder="Enter post title"
							type="text"
						/>
					</div>
					{errors.title && <span className="text-red-600">{errors.title.message}</span>}
				</div>

				<div className="lg:order-3 w-full min-w-0 overflow-hidden">
					<div className="lg:text-[20px]">Text</div>
					<div
						className={
							errors.content
								? "break-all rounded-[5px] border border-red-500 bg-white"
								: "break-all bg-white"
						}
					>
						<Controller
							name="content"
							control={control}
							rules={VALIDATE_CONTENT}
							render={({ field: { onChange, onBlur, value } }) => (
								<PostMarkdownEditor
									ref={editorRef}
									key={id ?? "new"}
									placeholder="Write your post content..."
									value={value}
									onChange={onChange}
									onBlur={onBlur}
									options={editorOptions}
								/>
							)}
						/>
					</div>
					{errors.content && <span className="text-red-600">{errors.content.message}</span>}
				</div>

				<div className="lg:order-2">
					<div className="lg:text-[20px]">
						Add photo <span className="text-text-secondary">(Optional)</span>
					</div>
					<label
						className={
							"h-24.5 w-full flex flex-col py-3 justify-center items-center text-sm "
							+ "text-text-secondary border border-text-secondary border-dashed rounded-md lg:h-43"
						}
					>
						<UploadIcon />
						<input
							ref={fileInputRef}
							type="file"
							className="hidden"
							accept="image/*"
							onChange={(e) => {
								void onFileChange(e)
							}}
						/>
						<span>Click to upload or drag and drop</span>
						<span>PNG, JPEG, GIF up to 500 KB</span>
					</label>

					{/* Превью загруженных изображений */}
					{watchedImageUrls.length > 0 && (
						<div className="flex flex-wrap gap-2 mt-2" data-testid="post-image-previews">
							{watchedImageUrls.map((url, index) => (
								<div key={`${url}-${index}`} className="relative h-20 w-20">
									<img
										src={url}
										alt={`Upload ${index + 1}`}
										className="h-20 w-20 rounded object-cover"
									/>
									<button
										type="button"
										data-testid={`post-image-remove-${index}`}
										aria-label={`Remove image ${index + 1}`}
										className={
											"absolute top-0.5 right-0.5 flex h-6 w-6 cursor-pointer "
											+ "items-center justify-center rounded-full bg-white/90 shadow-sm"
										}
										onClick={() => removeImage(index)}
									>
										<CloseIcon width={14} height={14} />
									</button>
								</div>
							))}
						</div>
					)}

					{/* Ошибка загрузки изображения */}
					{serverError && (
						<div data-testid="post-image-error" className="text-red-600 mt-2">
							{serverError}
						</div>
					)}
				</div>

				<div className="md:hidden">
					<Button
						fullWidth
						styles="mb-3"
						disabled={isPublishDisabled}
						variant="primary"
						type="submit"
					>
						Post Now
					</Button>
					<div className="flex justify-between gap-4">
						<Button
							fullWidth
							variant="secondary"
							type="button"
							onClick={handleSaveDraft}
							disabled={!canEdit}
						>
							Save Draft
						</Button>
						<Button
							fullWidth
							variant="secondary"
							type="button"
							onClick={openPreview}
						>
							Preview
						</Button>
					</div>
				</div>
			</form>
			{previewData && (
				<PostPublicationPreviewModal
					close={() => setPreviewData(null)}
					title={previewData.title}
					content={previewData.content}
					image_urls={previewData.image_urls}
				/>
			)}
		</div>
	)
}