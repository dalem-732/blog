import { describe, expect, it } from "vitest"
import {
	POST_IMAGE_FORMAT_ERROR,
	POST_IMAGE_MAX_SIZE_BYTES,
	POST_IMAGE_SECURITY_ERROR,
	POST_IMAGE_SIZE_ERROR,
	validatePostImageFile,
} from "@/widgets/post-form/model/image-validation"

const createPngFile = (size = 64): File => {
	const bytes = new Uint8Array([
		0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
		...new Array(size).fill(0),
	])

	return new File([bytes], "post.png", { type: "image/png" })
}

const createJpegFile = (): File => {
	const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(64).fill(0)])

	return new File([bytes], "post.jpg", { type: "image/jpeg" })
}

const createWebpFile = (): File => {
	const bytes = new Uint8Array([
		0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00,
		0x57, 0x45, 0x42, 0x50,
		...new Array(32).fill(0),
	])

	return new File([bytes], "post.webp", { type: "image/webp" })
}

describe("validatePostImageFile", () => {
	it("принимает валидные png, jpeg, webp", async () => {
		expect((await validatePostImageFile(createPngFile())).ok).toBe(true)
		expect((await validatePostImageFile(createJpegFile())).ok).toBe(true)
		expect((await validatePostImageFile(createWebpFile())).ok).toBe(true)
	})

	it("отклоняет gif через format error", async () => {
		const file = new File([createPngFile()], "post.gif", { type: "image/gif" })
		const result = await validatePostImageFile(file)

		expect(result.ok).toBe(false)
		if (!result.ok) {
			expect(result.message).toBe(POST_IMAGE_FORMAT_ERROR)
		}
	})

	it("отклоняет слишком большой файл", async () => {
		const largeBytes = new Uint8Array(POST_IMAGE_MAX_SIZE_BYTES + 1)
		largeBytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
		const file = new File([largeBytes], "large.png", { type: "image/png" })

		const result = await validatePostImageFile(file)

		expect(result.ok).toBe(false)
		if (!result.ok) {
			expect(result.message).toBe(POST_IMAGE_SIZE_ERROR)
		}
	})

	it("отклоняет несоответствие mime и сигнатуры", async () => {
		const file = new File([createPngFile()], "post.png", { type: "image/jpeg" })
		const result = await validatePostImageFile(file)

		expect(result.ok).toBe(false)
		if (!result.ok) {
			expect(result.message).toBe(POST_IMAGE_SECURITY_ERROR)
		}
	})

	it("отклоняет двойное расширение через security error", async () => {
		const file = new File([createPngFile()], "post.jpg.png", { type: "image/png" })
		const result = await validatePostImageFile(file)

		expect(result.ok).toBe(false)
		if (!result.ok) {
			expect(result.message).toBe(POST_IMAGE_SECURITY_ERROR)
		}
	})
})
