import { createSlice, type PayloadAction } from "@reduxjs/toolkit"
import type { IUser, IUserState } from "./types"

const initialState: IUserState = {
	user: null,
	isLoading: false,
	isError: ""
}

export const userSlice = createSlice({
	name: "user",
	initialState,
	reducers: {
		fetchingUsers: (state, action:PayloadAction<IUser>) => {
			state.user = action.payload
			state.isLoading = false
			state.isError = ""
		},
		errorUsers: (state, action:PayloadAction<string>) => {
			state.isError = action.payload
			state.isLoading = false
		},
		loadingUser: (state, action:PayloadAction<boolean>) => {
			state.isLoading = action.payload
			if (action.payload) {
				state.isError = ""
			}
		}, 
		resetUser: (state) => {
			state.user = null
			state.isError = ""
			state.isLoading = false
		},
	},
})

export const { fetchingUsers, errorUsers, loadingUser, resetUser } = userSlice.actions
export const userReducer = userSlice.reducer
