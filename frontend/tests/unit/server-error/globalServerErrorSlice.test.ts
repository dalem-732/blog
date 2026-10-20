import { describe, expect, it } from "vitest"
import {
	clearGlobalServerError,
	globalServerErrorReducer,
	setGlobalServerError,
} from "@/app/store/globalServerErrorSlice"

describe("globalServerErrorSlice", () => {
	it("starts inactive", () => {
		expect(globalServerErrorReducer(undefined, { type: "@@INIT" })).toEqual({ active: false })
	})

	it("setGlobalServerError activates the flag", () => {
		const state = globalServerErrorReducer(undefined, setGlobalServerError())
		expect(state).toEqual({ active: true })
	})

	it("clearGlobalServerError deactivates the flag", () => {
		const active = globalServerErrorReducer(undefined, setGlobalServerError())
		const cleared = globalServerErrorReducer(active, clearGlobalServerError())
		expect(cleared).toEqual({ active: false })
	})
})
