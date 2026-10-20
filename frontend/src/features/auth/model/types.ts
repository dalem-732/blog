export interface IAuth {
	isLoginModalOpen: boolean,
	isForgotPasswordModalOpen: boolean,
	isAuth: boolean
	isBootstrapping: boolean
	isLoading: boolean
	error: string | null
	success: string | null
	protectedRoutePendingKey: string | null
	protectedAuthDismissedFor: string | null
	pendingRedirectPath: string | null
	pendingResendEmail: string | null
}

export interface IRegister {
	email: string
	username: string
	password: string
	confirm_password: string
	privacy_policy: boolean
}

export interface IRegisterForm extends IRegister {
	data_processing: boolean
}

export interface ILogin {
	email: string
	password: string
}

export interface IPasswordResetRequest {
	email: string
}

export interface IPasswordResetConfirm {
	token: string
	password: string
	confirm_password: string
}