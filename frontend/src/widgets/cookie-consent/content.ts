import { resolveLocale, type AppLocale } from "@/shared/locale"

interface ICookieConsentCopy {
	ariaLabel: string
	title: string
	text: string
	policyLabel: string
	accept: string
}

const copy: Record<AppLocale, ICookieConsentCopy> = {
	ru: {
		ariaLabel: "Уведомление об использовании файлов Cookie",
		title: "Мы используем файлы Cookie",
		text:
			"Мы используем файлы Cookie, чтобы обеспечить корректную работу сайта, "
			+ "анализировать трафик и улучшать ваш пользовательский опыт. "
			+ "Продолжая просматривать наш сайт, вы соглашаетесь с нашей ",
		policyLabel: "Политикой использования Cookie",
		accept: "Принять",
	},
	en: {
		ariaLabel: "Cookie notice",
		title: "We use cookies",
		text:
			"We use cookies to keep the site working correctly, analyse traffic "
			+ "and improve your experience. By continuing to browse our site, you agree to our ",
		policyLabel: "Cookie Policy",
		accept: "Accept",
	},
}

export const resolveCookieConsentCopy = (): ICookieConsentCopy => copy[resolveLocale()]
