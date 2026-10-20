import axios from "axios"
import { publicApi, privateApi } from "./config"
import { registerGlobalServerErrorInterceptor } from "./registerGlobalServerErrorInterceptor"

registerGlobalServerErrorInterceptor(axios)
registerGlobalServerErrorInterceptor(publicApi)
registerGlobalServerErrorInterceptor(privateApi)
