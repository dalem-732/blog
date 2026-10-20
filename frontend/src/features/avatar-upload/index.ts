export {
	AVATAR_ACCEPT,
	AVATAR_MAX_SIZE_BYTES,
	FORMAT_ERROR_MESSAGE,
	SIZE_ERROR_MESSAGE,
	detectImageTypeFromBytes,
	hasDangerousFileName,
	validateAvatarDimensions,
	validateAvatarFile,
} from "./lib/avatar-validation"
export { AVATAR_OUTPUT_SIZE, cropAvatarToFile, getCenterCropRect } from "./lib/crop-avatar"
export {
	AVATAR_UPLOAD_ERROR_FALLBACK,
	mapAvatarUploadApiError,
} from "./lib/map-avatar-upload-api-error"
