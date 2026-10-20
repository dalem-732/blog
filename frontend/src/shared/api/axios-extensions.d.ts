import "axios"

declare module "axios" {
	export interface AxiosRequestConfig {
		skipGlobalServerError?: boolean
	}
}
