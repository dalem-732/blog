import { createSlice } from "@reduxjs/toolkit"

type GlobalServerErrorState = {
	active: boolean
}

const initialState: GlobalServerErrorState = {
	active: false,
}

export const globalServerErrorSlice = createSlice({
	name: "globalServerError",
	initialState,
	reducers: {
		setGlobalServerError: (state) => {
			state.active = true
		},
		clearGlobalServerError: (state) => {
			state.active = false
		},
	},
})

export const { setGlobalServerError, clearGlobalServerError } = globalServerErrorSlice.actions
export const globalServerErrorReducer = globalServerErrorSlice.reducer
