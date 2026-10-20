import axios from "axios"
import { store } from "@/app/store/config"
import { clearGlobalServerError } from "@/app/store/globalServerErrorSlice"

export const isHttpServerError = (error: unknown) =>
	axios.isAxiosError(error) && error.response?.status === 500

export const retryServerError = () => {
	store.dispatch(clearGlobalServerError())
	globalThis.location.reload()
}
