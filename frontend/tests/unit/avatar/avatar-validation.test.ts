import { describe, expect, it } from "vitest"
import {
	AVATAR_MAX_SIZE_BYTES,
	detectImageTypeFromBytes,
	FORMAT_ERROR_MESSAGE,
	getCenterCropRect,
	hasDangerousFileName,
	validateAvatarDimensions,
	validateAvatarFile,
} from "@/features/avatar-upload"

const createPngFile = (size = 128): File => {
	const bytes = new Uint8Array([
		0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
		...new Array(size).fill(0),
	])

	return new File([bytes], "avatar.png", { type: "image/png" })
}

const createJpegFile = (): File => {
	const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(64).fill(0)])

	return new File([bytes], "avatar.jpg", { type: "image/jpeg" })
}

const createWebpFile = (): File => {
	const bytes = new Uint8Array([
		0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00,
		0x57, 0x45, 0x42, 0x50,
		...new Array(32).fill(0),
	])

	return new File([bytes], "avatar.webp", { type: "image/webp" })
}

describe("hasDangerousFileName", () => {
	it("отклоняет двойное расширение", () => {
		expect(hasDangerousFileName("avatar.png.exe")).toBe(true)
		expect(hasDangerousFileName("avatar.jpg.png")).toBe(true)
	})

	it("отклоняет null byte injection", () => {
		expect(hasDangerousFileName("avatar.png\0.svg")).toBe(true)
	})

	it("не считает одиночное недопустимое расширение security-риском", () => {
		expect(hasDangerousFileName("avatar.svg")).toBe(false)
		expect(hasDangerousFileName("avatar.gif")).toBe(false)
		expect(hasDangerousFileName("avatar")).toBe(false)
	})

	it("принимает допустимые расширения", () => {
		expect(hasDangerousFileName("avatar.png")).toBe(false)
		expect(hasDangerousFileName("avatar.JPG")).toBe(false)
	})
})

describe("detectImageTypeFromBytes", () => {
	it("определяет png, jpeg и webp по сигнатуре", () => {
		expect(detectImageTypeFromBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe("png")
		expect(detectImageTypeFromBytes(new Uint8Array([0xff, 0xd8, 0xff]))).toBe("jpeg")
		expect(
			detectImageTypeFromBytes(
				new Uint8Array([
					0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00,
					0x57, 0x45, 0x42, 0x50,
				]),
			),
		).toBe("webp")
	})

	it("отклоняет svg-подобный контент", () => {
		const svgBytes = new TextEncoder().encode('<?xml version="1.0"?><svg></svg>')
		expect(detectImageTypeFromBytes(svgBytes)).toBeNull()
	})
})

describe("validateAvatarFile", () => {
	it("принимает валидный png", async () => {
		const result = await validateAvatarFile(createPngFile())
		expect(result.ok).toBe(true)
	})

	it("принимает валидный jpeg и webp", async () => {
		expect((await validateAvatarFile(createJpegFile())).ok).toBe(true)
		expect((await validateAvatarFile(createWebpFile())).ok).toBe(true)
	})

	it("принимает валидный jpeg с расширением .jpeg", async () => {
		const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(64).fill(0)])
		const file = new File([bytes], "avatar.jpeg", { type: "image/jpeg" })

		expect((await validateAvatarFile(file)).ok).toBe(true)
	})

	it("принимает валидный jpeg без mime-type (типично для некоторых ОС/браузеров)", async () => {
		const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(43 * 1024).fill(0)])
		const file = new File([bytes], "photo.jpg", { type: "" })

		expect((await validateAvatarFile(file)).ok).toBe(true)
	})

	it("принимает image/jpg как синоним image/jpeg", async () => {
		const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(64).fill(0)])
		const file = new File([bytes], "avatar.jpg", { type: "image/jpg" })

		expect((await validateAvatarFile(file)).ok).toBe(true)
	})

	it("отклоняет слишком большой файл", async () => {
		const largeBytes = new Uint8Array(AVATAR_MAX_SIZE_BYTES + 1)
		largeBytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
		const file = new File([largeBytes], "large.png", { type: "image/png" })

		const result = await validateAvatarFile(file)

		expect(result.ok).toBe(false)
		if (!result.ok) {
			expect(result.message).toContain("300")
		}
	})

	it("отклоняет неверный mime-type", async () => {
		const file = new File([createPngFile()], "avatar.png", { type: "text/plain" })
		const result = await validateAvatarFile(file)

		expect(result.ok).toBe(false)
		if (!result.ok) {
			expect(result.message).toBe(FORMAT_ERROR_MESSAGE)
		}
	})

	it("отклоняет недопустимое расширение через format error", async () => {
		const file = new File([createPngFile()], "avatar.gif", { type: "image/gif" })
		const result = await validateAvatarFile(file)

		expect(result.ok).toBe(false)
		if (!result.ok) {
			expect(result.message).toBe(FORMAT_ERROR_MESSAGE)
		}
	})

	it("отклоняет файл без расширения через format error", async () => {
		const file = new File([createPngFile()], "avatar", { type: "image/png" })
		const result = await validateAvatarFile(file)

		expect(result.ok).toBe(false)
		if (!result.ok) {
			expect(result.message).toBe(FORMAT_ERROR_MESSAGE)
		}
	})

	it("отклоняет двойное расширение через security error", async () => {
		const file = new File([createPngFile()], "avatar.jpg.png", { type: "image/png" })
		const result = await validateAvatarFile(file)

		expect(result.ok).toBe(false)
		if (!result.ok) {
			expect(result.message).toContain("security")
		}
	})

	it("отклоняет несоответствие mime и сигнатуры", async () => {
		const file = new File([createPngFile()], "avatar.png", { type: "image/jpeg" })
		const result = await validateAvatarFile(file)

		expect(result.ok).toBe(false)
		if (!result.ok) {
			expect(result.message).toContain("security")
		}
	})
})

describe("validateAvatarDimensions", () => {
	it("требует минимум 64x64", () => {
		expect(validateAvatarDimensions(64, 64).ok).toBe(true)
		expect(validateAvatarDimensions(63, 64).ok).toBe(false)
	})
})

describe("getCenterCropRect", () => {
	it("обрезает по центру квадратом", () => {
		expect(getCenterCropRect(200, 100)).toEqual({
			sourceX: 50,
			sourceY: 0,
			sourceSize: 100,
		})
	})
})
