import { describe, expect, it } from "vitest"
import { getSimplemdeOptions } from "@/widgets/post-form/model/simplemde.options"

describe("getSimplemdeOptions", () => {
	it("disables autosave to avoid stale drafts overwriting long posts", () => {
		const options = getSimplemdeOptions("new")

		expect(options.autosave?.enabled).toBe(false)
		expect(options.autosave?.uniqueId).toBe("postlink-editor-new")
	})

	it("uses a unique storage id per editor instance", () => {
		expect(getSimplemdeOptions("draft-1").autosave?.uniqueId).toBe("postlink-editor-draft-1")
		expect(getSimplemdeOptions("post-42").autosave?.uniqueId).toBe("postlink-editor-post-42")
	})
})
