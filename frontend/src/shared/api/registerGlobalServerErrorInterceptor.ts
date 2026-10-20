import axios, { type AxiosInstance, type AxiosRequestConfig } from "axios"
import { store } from "@/app/store/config"
import { setGlobalServerError } from "@/app/store/globalServerErrorSlice"

type AxiosRequestConfigWithSkipGlobalServerError = AxiosRequestConfig & {
	skipGlobalServerError?: boolean
}

export const registerGlobalServerErrorInterceptor = (instance: AxiosInstance) => {
	instance.interceptors.response.use(
		(response) => response,
		(error) => {
			if (axios.isAxiosError(error)) {
				const config = error.config as AxiosRequestConfigWithSkipGlobalServerError | undefined
				const status = error.response?.status
				if (status === 500 && !config?.skipGlobalServerError) {
					store.dispatch(setGlobalServerError())
				}
			}

			return Promise.reject(error)
		},
	)
}
