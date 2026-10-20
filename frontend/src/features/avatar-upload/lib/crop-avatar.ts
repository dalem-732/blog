import { AVATAR_CROP_SIZE } from "./avatar-validation"

export const AVATAR_OUTPUT_SIZE = AVATAR_CROP_SIZE

export type CenterCropRect = {
	sourceX: number
	sourceY: number
	sourceSize: number
}

export const getCenterCropRect = (width: number, height: number): CenterCropRect => {
	const sourceSize = Math.min(width, height)

	return {
		sourceX: Math.floor((width - sourceSize) / 2),
		sourceY: Math.floor((height - sourceSize) / 2),
		sourceSize,
	}
}

const loadImageFromFile = (file: Blob): Promise<HTMLImageElement> =>
	new Promise((resolve, reject) => {
		const objectUrl = URL.createObjectURL(file)
		const image = new Image()

		image.onload = () => {
			URL.revokeObjectURL(objectUrl)
			resolve(image)
		}

		image.onerror = () => {
			URL.revokeObjectURL(objectUrl)
			reject(new Error("Failed to load image"))
		}

		image.src = objectUrl
	})

const canvasToBlob = (canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> =>
	new Promise((resolve, reject) => {
		canvas.toBlob(
			(blob) => {
				if (!blob) {
					reject(new Error("Failed to encode image"))
					return
				}

				resolve(blob)
			},
			type,
			quality,
		)
	})

export const cropAvatarToFile = async (file: File): Promise<File> => {
	const image = await loadImageFromFile(file)
	const { sourceX, sourceY, sourceSize } = getCenterCropRect(image.naturalWidth, image.naturalHeight)

	const canvas = document.createElement("canvas")
	canvas.width = AVATAR_OUTPUT_SIZE
	canvas.height = AVATAR_OUTPUT_SIZE

	const context = canvas.getContext("2d")

	if (!context) {
		throw new Error("Canvas is not supported")
	}

	context.drawImage(
		image,
		sourceX,
		sourceY,
		sourceSize,
		sourceSize,
		0,
		0,
		AVATAR_OUTPUT_SIZE,
		AVATAR_OUTPUT_SIZE,
	)

	const outputType = "image/webp"
	const outputBlob = await canvasToBlob(canvas, outputType, 0.9)
	const extension = ".webp"

	return new File([outputBlob], `avatar${extension}`, {
		type: outputType,
		lastModified: Date.now(),
	})
}
