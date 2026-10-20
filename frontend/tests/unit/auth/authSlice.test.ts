import { beforeAll, describe, expect, it } from "vitest"

type AuthSliceModule = typeof import("@/features/auth/model/slice")

let authReducer: AuthSliceModule["authReducer"]
let logout: AuthSliceModule["logout"]
let setSessionActive: AuthSliceModule["setSessionActive"]
let setIsOpenModal: AuthSliceModule["setIsOpenModal"]
let setProtectedRoutePendingKey: AuthSliceModule["setProtectedRoutePendingKey"]
let dismissProtectedAuthModal: AuthSliceModule["dismissProtectedAuthModal"]
let setPendingResendEmail: AuthSliceModule["setPendingResendEmail"]

beforeAll(async () => {
	const mod = await import("@/features/auth/model/slice")
	authReducer = mod.authReducer
	logout = mod.logout
	setSessionActive = mod.setSessionActive
	setIsOpenModal = mod.setIsOpenModal
	setProtectedRoutePendingKey = mod.setProtectedRoutePendingKey
	dismissProtectedAuthModal = mod.dismissProtectedAuthModal
	setPendingResendEmail = mod.setPendingResendEmail
})

describe("auth slice — isLoginModalOpen", () => {
	it("setIsOpenModal(true) открывает модалку входа", () => {
		const state = authReducer(undefined, setIsOpenModal(true))
		expect(state.isLoginModalOpen).toBe(true)
	})

	it("setIsOpenModal(false) закрывает модалку входа", () => {
		const open = authReducer(undefined, setIsOpenModal(true))
		const closed = authReducer(open, setIsOpenModal(false))
		expect(closed.isLoginModalOpen).toBe(false)
	})

	it("logout не сбрасывает isLoginModalOpen — закрытие явное через setIsOpenModal", () => {
		const open = authReducer(undefined, setIsOpenModal(true))
		const afterLogout = authReducer(open, logout())
		expect(afterLogout.isLoginModalOpen).toBe(true)
	})

	it("setSessionActive не закрывает модалку — закрытие явное через setIsOpenModal", () => {
		const open = authReducer(undefined, setIsOpenModal(true))
		const afterLogin = authReducer(open, setSessionActive())
		expect(afterLogin.isLoginModalOpen).toBe(true)
		expect(afterLogin.isAuth).toBe(true)
	})
})

describe("auth slice — protected route modal", () => {
	it("setProtectedRoutePendingKey сохраняет ключ активного protected URL", () => {
		const state = authReducer(undefined, setProtectedRoutePendingKey("/profile"))
		expect(state.protectedRoutePendingKey).toBe("/profile")
	})

	it("dismissProtectedAuthModal закрывает модалку и помечает URL как dismissed", () => {
		let state = authReducer(undefined, setIsOpenModal(true))
		state = authReducer(state, setProtectedRoutePendingKey("/profile"))
		state = authReducer(state, dismissProtectedAuthModal())
		expect(state.isLoginModalOpen).toBe(false)
		expect(state.protectedRoutePendingKey).toBeNull()
		expect(state.protectedAuthDismissedFor).toBe("/profile")
	})

	it("setSessionActive сбрасывает protected route state", () => {
		let state = authReducer(undefined, setProtectedRoutePendingKey("/profile"))
		state = authReducer(state, dismissProtectedAuthModal())
		state = authReducer(state, setSessionActive())
		expect(state.protectedRoutePendingKey).toBeNull()
		expect(state.protectedAuthDismissedFor).toBeNull()
	})
})

describe("auth slice — pendingResendEmail", () => {
	it("setPendingResendEmail сохраняет email для prefill resend-формы", () => {
		const state = authReducer(undefined, setPendingResendEmail("user@example.com"))
		expect(state.pendingResendEmail).toBe("user@example.com")
	})

	it("setPendingResendEmail(null) очищает email", () => {
		let state = authReducer(undefined, setPendingResendEmail("user@example.com"))
		state = authReducer(state, setPendingResendEmail(null))
		expect(state.pendingResendEmail).toBeNull()
	})

	it("logout сбрасывает pendingResendEmail", () => {
		let state = authReducer(undefined, setPendingResendEmail("user@example.com"))
		state = authReducer(state, logout())
		expect(state.pendingResendEmail).toBeNull()
	})

	it("setSessionActive сбрасывает pendingResendEmail", () => {
		let state = authReducer(undefined, setPendingResendEmail("user@example.com"))
		state = authReducer(state, setSessionActive())
		expect(state.pendingResendEmail).toBeNull()
	})
})

describe("auth slice — bootstrap", () => {
	it("isBootstrapping=true по умолчанию, пока не пришёл ответ GET /users/me", () => {
		const state = authReducer(undefined, { type: "@@INIT" })
		expect(state.isBootstrapping).toBe(true)
		expect(state.isAuth).toBe(false)
	})

	it("setSessionActive снимает isBootstrapping и выставляет isAuth", () => {
		const state = authReducer(undefined, setSessionActive())
		expect(state.isBootstrapping).toBe(false)
		expect(state.isAuth).toBe(true)
	})
})