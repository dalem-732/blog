import { createSlice } from "@reduxjs/toolkit"
import type { PayloadAction } from "@reduxjs/toolkit"
import type { IPostFull, IPostShort, IPostState } from "./types"

const initialState: IPostState = {
	posts: [],
	feedTotal: 0,
	isLoading: false,
	error: "",
	profilePosts: [],
	profileTotal: 0,
	profileIsLoading: false,
	profileError: null,
	savedPosts: [],
	savedTotal: 0,
	savedIsLoading: false,
	savedError: null,
	editPost: null,
	editPostLoading: false,
	editPostError: null,
	editPostErrorStatus: null,
}

export const postSlice = createSlice({
	name: "posts",
	initialState,
	reducers: {
		loadingPosts: (state, action: PayloadAction<boolean>) => {
			state.isLoading = action.payload
			if (action.payload) {
				state.error = ""
			}
		},
		fetchingPosts: (state, action: PayloadAction<{ items: IPostShort[]; total: number }>) => {
			state.posts = action.payload.items
			state.feedTotal = action.payload.total
			state.isLoading = false
			state.error = ""
		},
		errorPosts: (state, action: PayloadAction<string>) => {
			state.error = action.payload
			state.isLoading = false
		},
		loadingProfilePosts: (state, action: PayloadAction<boolean>) => {
			state.profileIsLoading = action.payload
			if (action.payload) {
				state.profileError = null
			}
		},
		fetchingProfilePosts: (state, action: PayloadAction<{ items: IPostShort[]; total: number }>) => {
			state.profilePosts = action.payload.items
			state.profileTotal = action.payload.total
			state.profileIsLoading = false
			state.profileError = null
		},
		errorProfilePosts: (state, action: PayloadAction<string>) => {
			state.profileError = action.payload
			state.profileIsLoading = false
		},
		addPost: (state, action: PayloadAction<IPostShort>) => {
			state.posts.unshift(action.payload)
			state.feedTotal += 1
			state.isLoading = false
		},
		updatePostInState: (state, action: PayloadAction<IPostShort>) => {
			const index = state.posts.findIndex((p) => p.id === action.payload.id)
			if (index !== -1) {
				state.posts[index] = action.payload
			}
		},
		deletePostInState: (state, action: PayloadAction<string>) => {
			const postId = String(action.payload)
			state.posts = state.posts.filter((post) => String(post.id) !== postId)
			state.profilePosts = state.profilePosts.filter((post) => String(post.id) !== postId)
			if (state.profileTotal > 0) {
				state.profileTotal -= 1
			}
			if (state.feedTotal > 0) {
				state.feedTotal -= 1
			}
			state.isLoading = false
		},
		upsertProfileDraft: (state, action: PayloadAction<IPostShort>) => {
			const postId = String(action.payload.id)
			const index = state.profilePosts.findIndex((post) => String(post.id) === postId)
			if (index !== -1) {
				state.profilePosts[index] = action.payload
			} else {
				state.profilePosts.unshift(action.payload)
				state.profileTotal += 1
			}
			state.isLoading = false
		},
		removeProfileDraftIfPresent: (state, action: PayloadAction<string>) => {
			const postId = String(action.payload)
			const hadDraft = state.profilePosts.some((post) => String(post.id) === postId)
			if (!hadDraft) {
				return
			}
			state.profilePosts = state.profilePosts.filter((post) => String(post.id) !== postId)
			if (state.profileTotal > 0) {
				state.profileTotal -= 1
			}
		},
		addPostToFeedIfMissing: (state, action: PayloadAction<IPostShort>) => {
			const postId = String(action.payload.id)
			const feedIndex = state.posts.findIndex((post) => String(post.id) === postId)
			if (feedIndex !== -1) {
				state.posts[feedIndex] = action.payload
			} else {
				state.posts.unshift(action.payload)
				state.feedTotal += 1
			}
			state.isLoading = false
		},
		loadingSavedPosts: (state, action: PayloadAction<boolean>) => {
			state.savedIsLoading = action.payload
			if (action.payload) {
				state.savedError = null
			}
		},
		fetchingSavedPosts: (state, action: PayloadAction<{ items: IPostShort[]; total: number }>) => {
			state.savedPosts = action.payload.items
			state.savedTotal = action.payload.total
			state.savedIsLoading = false
			state.savedError = null
		},
		errorSavedPosts: (state, action: PayloadAction<string>) => {
			state.savedError = action.payload
			state.savedIsLoading = false
		},
		loadingEditPost: (state, action: PayloadAction<boolean>) => {
			state.editPostLoading = action.payload
			if (action.payload) {
				state.editPostError = null
				state.editPostErrorStatus = null
			}
		},
		setEditPost: (state, action: PayloadAction<IPostFull>) => {
			state.editPost = action.payload
			state.editPostLoading = false
			state.editPostError = null
			state.editPostErrorStatus = null
		},
		errorEditPost: (state, action: PayloadAction<{ message: string; status?: number }>) => {
			state.editPostError = action.payload.message
			state.editPostErrorStatus = action.payload.status ?? null
			state.editPostLoading = false
		},
		clearEditPost: (state) => {
			state.editPost = null
			state.editPostLoading = false
			state.editPostError = null
			state.editPostErrorStatus = null
		},
		syncPostAuthorUsername: (state, action: PayloadAction<{ from: string; to: string }>) => {
			const fromLower = action.payload.from.toLowerCase()

			const syncAuthor = (post: IPostShort) => {
				if (post.author_username.toLowerCase() === fromLower) {
					post.author_username = action.payload.to
				}
			}

			state.posts.forEach(syncAuthor)
			state.profilePosts.forEach(syncAuthor)
			state.savedPosts.forEach(syncAuthor)

			if (state.editPost?.author_username.toLowerCase() === fromLower) {
				state.editPost.author_username = action.payload.to
			}
		},
		setSavedPosts: (state, action: PayloadAction<{ items: IPostShort[]; total: number }>) => {
			state.savedPosts = action.payload.items
			state.savedTotal = action.payload.total
			state.savedIsLoading = false
			state.savedError = null
		},
		addSavedPost: (state, action: PayloadAction<IPostShort>) => {
			if (state.savedPosts.some((p) => p.id === action.payload.id)) {
				return
			}
			state.savedPosts.unshift(action.payload)
			state.savedTotal += 1
		},
		removeSavedPost: (state, action: PayloadAction<string>) => {
			state.savedPosts = state.savedPosts.filter(p => p.id !== action.payload)
			if (state.savedTotal > 0) {
				state.savedTotal -= 1
			}
		},
		toggleSavedInPostList: (state, action: PayloadAction<{ postId: string; saved: boolean }>) => {
			const { postId, saved } = action.payload
			const post = state.posts.find(p => p.id === postId)
			if (post) post.is_saved = saved
			const savedPost = state.savedPosts.find(p => p.id === postId)
			if (savedPost) savedPost.is_saved = saved
			if (state.editPost?.id === postId) {
				state.editPost.is_saved = saved
			}
		},

		toggleLikedInPostList: (state, action: PayloadAction<{ postId: string; liked: boolean }>) => {
			const { postId, liked } = action.payload
			const updatePost = (post: IPostShort) => {
				if (post.id === postId) {
					post.is_liked = liked
				}
			}
			state.posts.forEach(updatePost)
			state.profilePosts.forEach(updatePost)
			state.savedPosts.forEach(updatePost)
			if (state.editPost?.id === postId) {
				state.editPost.is_liked = liked
			}
		},

		incrementLikesCount: (state, action: PayloadAction<string>) => {
			const postId = action.payload
			const update = (post: IPostShort) => {
				if (post.id === postId && post.likes_count !== undefined) {
					post.likes_count += 1
				}
			}
			state.posts.forEach(update)
			state.profilePosts.forEach(update)
			state.savedPosts.forEach(update)
			if (state.editPost?.id === postId && state.editPost.likes_count !== undefined) {
				state.editPost.likes_count += 1
			}
		},

		decrementLikesCount: (state, action: PayloadAction<string>) => {
			const postId = action.payload
			const update = (post: IPostShort) => {
				if (post.id === postId && post.likes_count !== undefined && post.likes_count > 0) {
					post.likes_count -= 1
				}
			}
			state.posts.forEach(update)
			state.profilePosts.forEach(update)
			state.savedPosts.forEach(update)
			if (
				state.editPost?.id === postId
				&& state.editPost.likes_count !== undefined
				&& state.editPost.likes_count > 0
			) {
				state.editPost.likes_count -= 1
			}
		},
	},
})

export const {
	loadingPosts,
	fetchingPosts,
	errorPosts,
	loadingProfilePosts,
	fetchingProfilePosts,
	errorProfilePosts,
	addPost,
	updatePostInState,
	deletePostInState,
	upsertProfileDraft,
	removeProfileDraftIfPresent,
	addPostToFeedIfMissing,
	loadingSavedPosts,
	fetchingSavedPosts,
	errorSavedPosts,
	loadingEditPost,
	setEditPost,
	errorEditPost,
	clearEditPost,
	syncPostAuthorUsername,
	setSavedPosts,
	addSavedPost,
	removeSavedPost,
	toggleSavedInPostList,
	toggleLikedInPostList,
	incrementLikesCount,
	decrementLikesCount,
} = postSlice.actions

export const postReducer = postSlice.reducer