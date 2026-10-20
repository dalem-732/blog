import type { RegisterOptions } from "react-hook-form"
import type { IPostForm } from "./type"

const forbiddenCharsRegex = /[<>&/\\@#$%^*={}[\]|~`\p{Emoji_Presentation}\p{Symbol}]/u

export const VALIDATE_TITLE: RegisterOptions<IPostForm, "title">= {
	required: "Field cannot be empty.",
	minLength: { value: 3, message: "Title must contain between 3 and 50 characters." },
	maxLength: { value:50, message: "Title must contain between 3 and 50 characters." },
	validate: (val) => !forbiddenCharsRegex.test(val) || "Title contains invalid characters."
}

export const VALIDATE_CONTENT: RegisterOptions<IPostForm, "content"> = {
	required: "Field cannot be empty.", 
	minLength: { value: 50, message: "Post text must contain between 50 and 5000 characters." },
	maxLength: { value: 5000, message: "Post text must contain between 50 and 5000 characters." }
}
