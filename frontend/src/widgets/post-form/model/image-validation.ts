import { detectImageTypeFromBytes, hasDangerousFileName } from "@/features/avatar-upload"

export const POST_IMAGE_MAX_SIZE_BYTES = 500 * 1024

export const POST_IMAGE_ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const

export const POST_IMAGE_ACCEPT = ".jpg,.jpeg,.png,.webp"

const POST_IMAGE_ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"])

export const POST_IMAGE_FORMAT_ERROR = "Invalid format. Only JPG, PNG, and WEBP are supported."
export const POST_IMAGE_SIZE_ERROR = "File is too large. Maximum size is 500 KB."
export const POST_IMAGE_SECURITY_ERROR = "File does not meet security requirements."

export type PostImageValidationResult
	= { ok: true } | { ok: false, message: string }

const getNormalizedExtension = (fileName: string): string => {
	const sanitizedName = fileName.split("\0")[0] ?? fileName
	const lastDotIndex = sanitizedName.lastIndexOf(".")

	if (lastDotIndex <= 0) {
		return ""
	}

	return sanitizedName.slice(lastDotIndex).toLowerCase()
}

const isAllowedMimeType = (mimeType: string): mimeType is (typeof POST_IMAGE_ALLOWED_MIME_TYPES)[number] =>
	(POST_IMAGE_ALLOWED_MIME_TYPES as readonly string[]).includes(mimeType)

const mimeTypeMatchesDetected = (mimeType: string, detectedType: "jpeg" | "png" | "webp" | null): boolean => {
	if (!detectedType) {
		return false
	}

	const mimeMap: Record<"jpeg" | "png" | "webp", string> = {
		jpeg: "image/jpeg",
		png: "image/png",
		webp: "image/webp",
	}

	return mimeMap[detectedType] === mimeType
}

export const validatePostImageFile = async (file: File): Promise<PostImageValidationResult> => {
	if (hasDangerousFileName(file.name)) {
		return { ok: false, message: POST_IMAGE_SECURITY_ERROR }
	}

	const extension = getNormalizedExtension(file.name)

	if (!extension || !POST_IMAGE_ALLOWED_EXTENSIONS.has(extension)) {
		return { ok: false, message: POST_IMAGE_FORMAT_ERROR }
	}

	if (!isAllowedMimeType(file.type)) {
		return { ok: false, message: POST_IMAGE_FORMAT_ERROR }
	}

	if (file.size > POST_IMAGE_MAX_SIZE_BYTES) {
		return { ok: false, message: POST_IMAGE_SIZE_ERROR }
	}

	const fileBytes = new Uint8Array(await file.arrayBuffer())
	const detectedType = detectImageTypeFromBytes(fileBytes)

	if (!detectedType || !mimeTypeMatchesDetected(file.type, detectedType)) {
		return { ok: false, message: POST_IMAGE_SECURITY_ERROR }
	}

	return { ok: true }
}

export const readFileAsDataUrl = (file: File): Promise<string> =>
	new Promise((resolve, reject) => {
		const reader = new FileReader()
		reader.onloadend = () => resolve(reader.result as string)
		reader.onerror = () => reject(reader.error ?? new Error("Failed to read file"))
		reader.readAsDataURL(file)
	})
