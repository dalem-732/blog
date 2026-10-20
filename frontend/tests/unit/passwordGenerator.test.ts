import { describe, it, expect } from "vitest"
import { generateSecurePassword, meetsGeneratedPasswordRules } from "@/shared/utils/passwordGenerator"

describe("generateSecurePassword", () => {
	it("generates valid password without email", () => {
		const password = generateSecurePassword()
		expect(password).toHaveLength(16)
		expect(meetsGeneratedPasswordRules(password)).toBe(true)
	})

	it("generates valid password that does not contain email local part", () => {
		const email = "testuser@example.com"
		for (let i = 0; i < 50; i++) {
			const password = generateSecurePassword(email)
			expect(meetsGeneratedPasswordRules(password, email)).toBe(true)
			expect(password.toLowerCase()).not.toContain("testuser")
		}
	})

	it("handles long email local part without substring collision", () => {
		const email = "verylonglocalpart@example.com"
		for (let i = 0; i < 20; i++) {
			const password = generateSecurePassword(email)
			expect(meetsGeneratedPasswordRules(password, email)).toBe(true)
		}
	})

	it("trims email before checking local part", () => {
		const email = "  spaced@example.com  "
		for (let i = 0; i < 20; i++) {
			const password = generateSecurePassword(email)
			expect(meetsGeneratedPasswordRules(password, email)).toBe(true)
			expect(password.toLowerCase()).not.toContain("spaced")
		}
	})
})

describe("meetsGeneratedPasswordRules", () => {
	it("rejects password containing email local part", () => {
		expect(meetsGeneratedPasswordRules("MySecretuser1!$", "user@example.com")).toBe(false)
	})

	it("accepts password matching all composition rules", () => {
		expect(meetsGeneratedPasswordRules("Abcdefghijk1!")).toBe(true)
	})
})
