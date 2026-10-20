// src/widgets/user-profile/UserProfile.tsx
import { type ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Button } from "@/shared/button"
import profile from "@/assets/images/profile.png"
import { Input } from "@/shared/input"
import { EditPencilIcon } from "@/assets/icons"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { updateUser, uploadAvatar } from "@/entities/user/model/actions"
import {
	AVATAR_ACCEPT,
	cropAvatarToFile,
	validateAvatarDimensions,
	validateAvatarFile,
} from "@/features/avatar-upload"

const readImageDimensions = (file: Blob): Promise<{ width: number; height: number }> =>
	new Promise((resolve, reject) => {
		const objectUrl = URL.createObjectURL(file)
		const image = new Image()

		image.onload = () => {
			URL.revokeObjectURL(objectUrl)
			resolve({ width: image.naturalWidth, height: image.naturalHeight })
		}

		image.onerror = () => {
			URL.revokeObjectURL(objectUrl)
			reject(new Error("Failed to read image dimensions"))
		}

		image.src = objectUrl
	})

interface UserProfileProps {
	onSavingChange?: (saving: boolean) => void
	onDirtyChange?: (dirty: boolean) => void
}

export const UserProfile = ({ onSavingChange, onDirtyChange }: UserProfileProps) => {
	const dispatch = useAppDispatch()
	const { user } = useAppSelector((state) => state.user)
	const serverUsername = user?.username ?? ""
	const [username, setUsername] = useState(serverUsername)
	const prevServerUsernameRef = useRef(serverUsername)
	const [avatarError, setAvatarError] = useState<string | null>(null)
	const [statusMessage, setStatusMessage] = useState<string | null>(null)
	const [isSaving, setIsSaving] = useState(false)
	const [isUploadingAvatar, setIsUploadingAvatar] = useState(false)
	const fileInputRef = useRef<HTMLInputElement>(null)

	// Обновляем локальное имя, когда серверное меняется
	useEffect(() => {
		if (serverUsername !== prevServerUsernameRef.current) {
			// Если локальное имя совпадает со старым серверным, обновляем его
			if (username === prevServerUsernameRef.current) {
				setUsername(serverUsername)
			}
			prevServerUsernameRef.current = serverUsername
		}
	}, [serverUsername, username])

	useEffect(() => {
		onSavingChange?.(isSaving)
	}, [isSaving, onSavingChange])

	const handleAvatarClick = () => {
		if (!isUploadingAvatar) {
			fileInputRef.current?.click()
		}
	}

	const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0]
		event.target.value = ""

		if (!file || !user) {
			return
		}

		setAvatarError(null)
		setStatusMessage(null)

		const validationResult = await validateAvatarFile(file)

		if (!validationResult.ok) {
			setAvatarError(validationResult.message)
			return
		}

		setIsUploadingAvatar(true)

		try {
			const dimensions = await readImageDimensions(file)
			const dimensionValidation = validateAvatarDimensions(dimensions.width, dimensions.height)

			if (!dimensionValidation.ok) {
				setAvatarError(dimensionValidation.message)
				return
			}

			const croppedFile = await cropAvatarToFile(file)
			await dispatch(uploadAvatar(croppedFile)).unwrap()
			setStatusMessage("Avatar updated successfully")
		} catch (error) {
			const message
				= typeof error === "string"
					? error
					: "Unable to upload avatar. Please try again."
			setAvatarError(message)
		} finally {
			setIsUploadingAvatar(false)
		}
	}

	const hasChanges = useMemo(() => {
		if (!user) {
			return false
		}
		return username !== user.username
	}, [user, username])

	useEffect(() => {
		onDirtyChange?.(hasChanges)
	}, [hasChanges, onDirtyChange])

	const handleSave = useCallback(async () => {
		if (!user || !hasChanges || isSaving) {
			return
		}

		setIsSaving(true)
		setStatusMessage(null)

		try {
			const payload: { username?: string } = {}
			if (username !== user.username) {
				payload.username = username
			}

			await dispatch(updateUser(payload)).unwrap()
			setStatusMessage("Profile saved successfully")
		} catch {
			setStatusMessage("Unable to save profile. Please try again.")
		} finally {
			setIsSaving(false)
		}
	}, [dispatch, hasChanges, isSaving, user, username])

	const avatarClassName = "w-24 h-24 rounded-full object-cover"
	const avatarSrc = user?.avatar_url || profile

	if (!user) {
		return null
	}

	return (
		<section
			className={
				"p-4 w-full flex flex-col gap-6 border-border-profile border rounded-md bg-white "
				+ "md:flex-row md:gap-12 md:max-w-229"
			}
		>
			<form
				id="profile-form"
				onSubmit={(event) => {
					event.preventDefault()
					handleSave()
				}}
				className="contents"
			>
				<div className="flex flex-col items-center gap-4">
					<h3 className="hidden md:block md:text-tablet-medium lg:text-lg text-text-primary">
						Profile Information
					</h3>
					<button
						type="button"
						onClick={handleAvatarClick}
						disabled={isUploadingAvatar}
						className="rounded-full disabled:opacity-60"
						aria-label="Upload avatar"
						data-testid="avatar-upload-trigger"
					>
						<img className={avatarClassName} src={avatarSrc} alt="profile" />
					</button>
					<div className="flex flex-col gap-2 items-center">
						<input
							type="file"
							ref={fileInputRef}
							onChange={handleFileChange}
							accept={AVATAR_ACCEPT}
							className="hidden"
							data-testid="avatar-file-input"
						/>
						<Button
							onClick={handleAvatarClick}
							variant="secondary"
							type="button"
							disabled={isUploadingAvatar}
						>
							{isUploadingAvatar ? "Uploading..." : "Upload image"}
						</Button>
						<p className="text-xs text-text-secondary text-center">
							JPG, PNG or WEBP up to 300 KB. Image is cropped to 250×250.
						</p>
						{avatarError && (
							<p className="text-xs text-red-600 text-center" data-testid="avatar-upload-error">
								{avatarError}
							</p>
						)}
					</div>
				</div>
				<div className="flex flex-col gap-4 grow md:max-w-140">
					<Input
						value={username}
						type="text"
						name="nickname"
						label="nickname"
						onChange={(event) => setUsername(event.target.value)}
						rightIcon={<EditPencilIcon />}
					/>
					<Input
						value={user.email}
						type="email"
						name="email"
						label="email"
						helperText="Email can't be changed"
						disabled
					/>
					{statusMessage && <p className="text-sm text-text-secondary">{statusMessage}</p>}
				</div>
			</form>
		</section>
	)
}