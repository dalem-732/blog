import { describe, expect, it } from "vitest"
import { isBotUserAgent } from "@/features/share-post/lib/isBotUserAgent"

describe("isBotUserAgent", () => {
	it.each([
		"facebookexternalhit/1.1",
		"Mozilla/5.0 (compatible; Twitterbot/1.0)",
		"TelegramBot (like TwitterBot)",
		"LinkedInBot/1.0",
		"WhatsApp/2.23",
		"Slackbot-LinkExpanding 1.0",
		"Mozilla/5.0 (compatible; Discordbot/2.0)",
	])("recognizes bot UA: %s", (ua) => {
		expect(isBotUserAgent(ua)).toBe(true)
	})

	it("returns false for a regular browser UA", () => {
		const ua 
			= "Mozilla/5.0 (Windows NT 10.0; Win64; x64) " 
		+ "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125 Safari/537.36"
		expect(isBotUserAgent(ua)).toBe(false)
	})

	it("returns false for empty/undefined/null input", () => {
		expect(isBotUserAgent("")).toBe(false)
		expect(isBotUserAgent(undefined)).toBe(false)
		expect(isBotUserAgent(null)).toBe(false)
	})
})