import { postReducer } from "@/entities/post/model/slice"
import { userReducer } from "@/entities/user"
import { authReducer } from "@/features/auth"
import { globalServerErrorReducer } from "@/app/store/globalServerErrorSlice"
import { notificationReducer } from "@/entities/notification"

export const rootReducer = {
	user: userReducer,
	auth: authReducer,
	post: postReducer,
	globalServerError: globalServerErrorReducer,
	notification: notificationReducer,
}
