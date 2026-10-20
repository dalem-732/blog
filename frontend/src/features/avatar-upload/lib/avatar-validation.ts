export const AVATAR_MAX_SIZE_BYTES = 300 * 1024
export const AVATAR_MIN_DIMENSION = 64
export const AVATAR_CROP_SIZE = 250

export const AVATAR_ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const

export const AVATAR_ACCEPT = ".jpg,.jpeg,.png,.webp"

const AVATAR_ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"])

export type AvatarValidationError = {
	ok: false
	message: string
}

export type AvatarValidationSuccess = {
	ok: true
}

export type AvatarValidationResult = AvatarValidationSuccess | AvatarValidationError

const SECURITY_ERROR_MESSAGE = "File does not meet security requirements."
export const FORMAT_ERROR_MESSAGE = "Invalid format. Only JPG, PNG, and WEBP are supported."
export const SIZE_ERROR_MESSAGE = "File is too large. Maximum size is 300 KB."
const DIMENSION_ERROR_MESSAGE = "Image must be at least 64×64 pixels."

const getNormalizedExtension = (fileName: string): string => {
	const sanitizedName = fileName.split("\0")[0] ?? fileName
	const lastDotIndex = sanitizedName.lastIndexOf(".")

	if (lastDotIndex <= 0) {
		return ""
	}

	return sanitizedName.slice(lastDotIndex).toLowerCase()
}

const getAllExtensions = (fileName: string): string[] => {
	const sanitizedName = fileName.split("\0")[0] ?? fileName
	const parts = sanitizedName.toLowerCase().split(".")

	if (parts.length <= 1) {
		return []
	}

	return parts.slice(1).map((part) => `.${part}`)
}

export const hasDangerousFileName = (fileName: string): boolean => {
	if (fileName.includes("\0")) {
		return true
	}

	return getAllExtensions(fileName).length > 1
}

type DetectedImageType = "jpeg" | "png" | "webp" | null

const readUint32 = (bytes: Uint8Array, offset: number): number =>
	(bytes[offset] ?? 0)
	| ((bytes[offset + 1] ?? 0) << 8)
	| ((bytes[offset + 2] ?? 0) << 16)
	| ((bytes[offset + 3] ?? 0) << 24)

const bytesStartWith = (bytes: Uint8Array, signature: number[]): boolean =>
	signature.every((value, index) => bytes[index] === value)

const containsAscii = (bytes: Uint8Array, pattern: string): boolean => {
	const patternBytes = new TextEncoder().encode(pattern)

	for (let index = 0; index <= bytes.length - patternBytes.length; index += 1) {
		let matches = true

		for (let patternIndex = 0; patternIndex < patternBytes.length; patternIndex += 1) {
			if (bytes[index + patternIndex] !== patternBytes[patternIndex]) {
				matches = false
				break
			}
		}

		if (matches) {
			return true
		}
	}

	return false
}

export const detectImageTypeFromBytes = (bytes: Uint8Array): DetectedImageType => {
	if (bytes.length < 3) {
		return null
	}

	if (bytesStartWith(bytes, [0xff, 0xd8, 0xff])) {
		return "jpeg"
	}

	if (bytesStartWith(bytes, [0x89, 0x50, 0x4e, 0x47])) {
		return "png"
	}

	if (bytes.length >= 12) {
		const isRiff = bytesStartWith(bytes, [0x52, 0x49, 0x46, 0x46])
		const isWebp = readUint32(bytes, 8) === 0x50424557

		if (isRiff && isWebp) {
			return "webp"
		}
	}

	if (containsAscii(bytes.slice(0, 256), "<svg") || containsAscii(bytes.slice(0, 256), "<?xml")) {
		return null
	}

	return null
}

const DETECTED_TYPE_MIME: Record<NonNullable<DetectedImageType>, string> = {
	jpeg: "image/jpeg",
	png: "image/png",
	webp: "image/webp",
}

const EXTENSIONS_BY_DETECTED_TYPE: Record<NonNullable<DetectedImageType>, readonly string[]> = {
	jpeg: [".jpg", ".jpeg"],
	png: [".png"],
	webp: [".webp"],
}

const normalizeMimeType = (mimeType: string): string => {
	if (mimeType === "image/jpg" || mimeType === "image/pjpeg") {
		return "image/jpeg"
	}

	return mimeType
}

const mimeTypeMatchesDetected = (mimeType: string, detectedType: DetectedImageType): boolean => {
	if (!detectedType) {
		return false
	}

	return DETECTED_TYPE_MIME[detectedType] === mimeType
}

const extensionMatchesDetected = (
	extension: string,
	detectedType: NonNullable<DetectedImageType>,
): boolean => EXTENSIONS_BY_DETECTED_TYPE[detectedType].includes(extension)

const isAllowedMimeType = (mimeType: string): mimeType is (typeof AVATAR_ALLOWED_MIME_TYPES)[number] =>
	(AVATAR_ALLOWED_MIME_TYPES as readonly string[]).includes(mimeType)

export const validateAvatarFile = async (file: File): Promise<AvatarValidationResult> => {
	if (hasDangerousFileName(file.name)) {
		return { ok: false, message: SECURITY_ERROR_MESSAGE }
	}

	const extension = getNormalizedExtension(file.name)

	if (!extension || !AVATAR_ALLOWED_EXTENSIONS.has(extension)) {
		return { ok: false, message: FORMAT_ERROR_MESSAGE }
	}

	if (file.size > AVATAR_MAX_SIZE_BYTES) {
		return { ok: false, message: SIZE_ERROR_MESSAGE }
	}

	const fileBytes = new Uint8Array(await file.arrayBuffer())
	const detectedType = detectImageTypeFromBytes(fileBytes)

	if (!detectedType || !extensionMatchesDetected(extension, detectedType)) {
		return { ok: false, message: SECURITY_ERROR_MESSAGE }
	}

	const normalizedMimeType = normalizeMimeType(file.type)

	if (normalizedMimeType) {
		if (!isAllowedMimeType(normalizedMimeType)) {
			return { ok: false, message: FORMAT_ERROR_MESSAGE }
		}

		if (!mimeTypeMatchesDetected(normalizedMimeType, detectedType)) {
			return { ok: false, message: SECURITY_ERROR_MESSAGE }
		}
	}

	return { ok: true }
}

export const validateAvatarDimensions = (
	width: number,
	height: number,
): AvatarValidationResult => {
	if (width < AVATAR_MIN_DIMENSION || height < AVATAR_MIN_DIMENSION) {
		return { ok: false, message: DIMENSION_ERROR_MESSAGE }
	}

	return { ok: true }
}
