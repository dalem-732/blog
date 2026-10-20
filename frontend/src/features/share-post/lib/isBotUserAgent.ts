// Стартовый набор краулеров соцсетей/мессенджеров, которым нужен pre-rendered
// OG-ответ бэкенда вместо голого SPA index.html. Держим синхронно с
// map $http_user_agent в frontend/docker/nginx.conf.
const BOT_USER_AGENT_PATTERNS: RegExp[] = [
	/facebookexternalhit/i,
	/Twitterbot/i,
	/TelegramBot/i,
	/LinkedInBot/i,
	/WhatsApp/i,
	/Slackbot/i,
	/Discordbot/i,
]

export function isBotUserAgent(userAgent: string | undefined | null): boolean {
	if (!userAgent) {
		return false
	}
	return BOT_USER_AGENT_PATTERNS.some((pattern) => pattern.test(userAgent))
}