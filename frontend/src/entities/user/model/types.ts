export interface IUser {
	id: string
	email: string
	username: string
	avatar_url: string
	role: string
	is_verified: boolean
	created_at: string
	is_social?: boolean
	has_password?: boolean
}

export interface IUserState {
	user: IUser | null
	isLoading: boolean
	isError: string | null
}