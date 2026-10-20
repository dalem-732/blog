import { createAsyncThunk } from "@reduxjs/toolkit"
import { privateApi, publicApi, SessionExpiredError } from "@/shared/api/config"
import type {
	IPostCreate,
	IPostUpdate,
	IPostShort,
	IPostDelete,
	IPostFull,
	IPostListPageResponse,
	ISavePostDraftPayload,
	IPostListQueryParams,
} from "./types"
import {
	addPost,
	addPostToFeedIfMissing,
	deletePostInState,
	errorEditPost,
	errorPosts,
	errorProfilePosts,
	errorSavedPosts,
	fetchingPosts,
	fetchingProfilePosts,
	fetchingSavedPosts,
	loadingEditPost,
	loadingPosts,
	loadingProfilePosts,
	loadingSavedPosts,
	removeProfileDraftIfPresent,
	setEditPost,
	updatePostInState,
	upsertProfileDraft,
	addSavedPost,
	removeSavedPost,
	toggleSavedInPostList,
	toggleLikedInPostList,
	incrementLikesCount,
	decrementLikesCount,
} from "./slice"
import { getAxiosErrorDetail, getAxiosErrorStatus } from "@/shared/api/axios-error"
import { logout } from "@/features/auth/model/slice"
import { resetUser } from "@/entities/user/model/slice"
import { mapDeletePostApiError } from "@/features/delete-post/lib/map-delete-post-api-error"
import { mapSaveDraftApiError } from "@/features/save-draft"
import type { RootState } from "@/app/store/config"

const findPostInLists = (state: RootState, postId: string): IPostShort | undefined => {
	const { posts, profilePosts, savedPosts } = state.post
	return posts.find((p: IPostShort) => p.id === postId)
		?? profilePosts.find((p: IPostShort) => p.id === postId)
		?? savedPosts.find((p: IPostShort) => p.id === postId)
}

const POST_MUTATION_ERROR_FALLBACK = "Something went wrong"

const handlePostMutationError = (
	error: unknown,
	dispatch: (action: unknown) => unknown,
	rejectWithValue: (value: string) => unknown,
	mapError: (error: unknown) => string = (mutationError) =>
		getAxiosErrorDetail(mutationError, POST_MUTATION_ERROR_FALLBACK),
) => {
	if (error instanceof SessionExpiredError) {
		dispatch(logout())
		dispatch(resetUser())
		return rejectWithValue("Session expired")
	}

	const message = mapError(error)
	dispatch(errorPosts(message))
	return rejectWithValue(message)
}

export const fetchPosts = createAsyncThunk(
	"posts/fetchPosts",
	async (params: IPostListQueryParams, { dispatch, rejectWithValue }) => {
		try {
			dispatch(loadingPosts(true))
			const response = await privateApi.get<IPostListPageResponse>(`/posts`, {
				params,
			})
			dispatch(fetchingPosts(response.data))
			return response.data
		} catch (error) {
			const message = getAxiosErrorDetail(error, "Failed to load posts")
			dispatch(errorPosts(message))
			return rejectWithValue(message)
		} finally {
			dispatch(loadingPosts(false))
		}
	},
)

export const fetchUserPosts = createAsyncThunk(
	"posts/fetchUserPosts",
	async (params: IPostListQueryParams, { dispatch, rejectWithValue }) => {
		try {
			dispatch(loadingProfilePosts(true))
			const response = await privateApi.get<IPostListPageResponse>(`/users/me/posts`, {
				params,
			})
			dispatch(fetchingProfilePosts(response.data))
			return response.data
		} catch (error) {
			const message = getAxiosErrorDetail(error, "Failed to load your posts")
			dispatch(errorProfilePosts(message))
			return rejectWithValue(message)
		} finally {
			dispatch(loadingProfilePosts(false))
		}
	},
)

export const fetchUserDrafts = createAsyncThunk(
	"posts/fetchUserDrafts",
	async (params: IPostListQueryParams, { dispatch, rejectWithValue }) => {
		try {
			dispatch(loadingProfilePosts(true))
			const response = await privateApi.get<IPostListPageResponse>(`/users/me/drafts`, {
				params,
			})
			dispatch(fetchingProfilePosts(response.data))
			return response.data
		} catch (error) {
			const message = getAxiosErrorDetail(error, "Failed to load drafts")
			dispatch(errorProfilePosts(message))
			return rejectWithValue(message)
		} finally {
			dispatch(loadingProfilePosts(false))
		}
	},
)

export const fetchPostById = createAsyncThunk(
	"posts/fetchPostById",
	async (postId: string, { dispatch, rejectWithValue, getState }) => {
		try {
			dispatch(loadingEditPost(true))
			const response = await publicApi.get<IPostFull>(`/posts/${postId}`)
			const fromList = findPostInLists(getState() as RootState, postId)
			const post: IPostFull = {
				...response.data,
				likes_count: fromList?.likes_count ?? response.data.likes_count ?? 0,
				is_liked: fromList?.is_liked ?? response.data.is_liked ?? false,
				is_saved: fromList?.is_saved ?? response.data.is_saved ?? false,
			}
			dispatch(setEditPost(post))
			return post
		} catch (error) {
			const status = getAxiosErrorStatus(error)
			const message = getAxiosErrorDetail(error, "Failed to load post")
			dispatch(errorEditPost({ message, status }))
			return rejectWithValue(message)
		}
	},
)

export const fetchSavedPosts = createAsyncThunk(
	"posts/fetchSavedPosts",
	async (params: IPostListQueryParams, { dispatch, rejectWithValue }) => {
		try {
			dispatch(loadingSavedPosts(true))
			const response = await privateApi.get<IPostListPageResponse>(`/posts/saved`, {
				params,
			})
			dispatch(fetchingSavedPosts(response.data))
			return response.data
		} catch (error) {
			const message = getAxiosErrorDetail(error, "Failed to load saved posts")
			dispatch(errorSavedPosts(message))
			return rejectWithValue(message)
		} finally {
			dispatch(loadingSavedPosts(false))
		}
	},
)

export const savePostDraft = createAsyncThunk(
	"posts/savePostDraft",
	async (draftData: ISavePostDraftPayload, { dispatch, rejectWithValue }) => {
		try {
			dispatch(loadingPosts(true))
			const { id, ...payload } = draftData
			if (id) {
				const response = await privateApi.put<IPostFull>(`/posts/${id}`, {
					...payload,
					is_published: false,
				}, {
					skipGlobalServerError: true,
				})
				dispatch(upsertProfileDraft(response.data))
				return response.data
			}

			const response = await privateApi.post<IPostFull>(`/posts/draft`, payload, {
				skipGlobalServerError: true,
			})
			dispatch(upsertProfileDraft(response.data))
			return response.data
		} catch (error) {
			if (error instanceof SessionExpiredError) {
				dispatch(logout())
				dispatch(resetUser())
				return rejectWithValue("Session expired")
			}
			const message = mapSaveDraftApiError(error)
			return rejectWithValue(message)
		} finally {
			dispatch(loadingPosts(false))
		}
	},
)

export const createPost = createAsyncThunk(
	"posts/createPost",
	async (postData: IPostCreate, { dispatch, rejectWithValue }) => {
		try {
			dispatch(loadingPosts(true))
			const response = await privateApi.post(`/posts`, postData, {
				skipGlobalServerError: true,
			})
			dispatch(addPost(response.data))
			return response.data
		} catch (error) {
			return handlePostMutationError(error, dispatch, rejectWithValue)
		} finally {
			dispatch(loadingPosts(false))
		}
	},
)

export const updatePost = createAsyncThunk(
	"posts/updatePost",
	async (post: IPostUpdate, { dispatch, rejectWithValue }) => {
		try {
			dispatch(loadingPosts(true))
			const response = await privateApi.put<IPostFull>(`/posts/${post.id}`, post, {
				skipGlobalServerError: true,
			})
			const updatedPost = response.data
			dispatch(updatePostInState(updatedPost))
			if (updatedPost.is_published) {
				dispatch(removeProfileDraftIfPresent(updatedPost.id))
				dispatch(addPostToFeedIfMissing(updatedPost))
			} else {
				dispatch(upsertProfileDraft(updatedPost))
			}
			return updatedPost
		} catch (error) {
			return handlePostMutationError(error, dispatch, rejectWithValue)
		} finally {
			dispatch(loadingPosts(false))
		}
	},
)

export const savePost = createAsyncThunk(
	"posts/savePost",
	async (post: IPostShort, { dispatch, rejectWithValue }) => {
		try {
			await privateApi.post(`/posts/${post.id}/saved`)
			dispatch(addSavedPost({ ...post, is_saved: true }))
			dispatch(toggleSavedInPostList({ postId: post.id, saved: true }))
			return post.id
		} catch (error) {
			return rejectWithValue(getAxiosErrorDetail(error, "Failed to save post"))
		}
	},
)

export const unsavePost = createAsyncThunk(
	"posts/unsavePost",
	async (postId: string, { dispatch, rejectWithValue }) => {
		try {
			await privateApi.delete(`/posts/${postId}/saved`)
			dispatch(removeSavedPost(postId))
			dispatch(toggleSavedInPostList({ postId, saved: false }))
			return postId
		} catch (error) {
			return rejectWithValue(getAxiosErrorDetail(error, "Failed to unsave post"))
		}
	},
)

export const likePost = createAsyncThunk(
	"posts/likePost",
	async (postId: string, { dispatch, rejectWithValue }) => {
		try {
			await privateApi.post(`/posts/${postId}/like`)
			dispatch(incrementLikesCount(postId))
			dispatch(toggleLikedInPostList({ postId, liked: true }))
			return postId
		} catch (error) {
			return rejectWithValue(getAxiosErrorDetail(error, "Failed to like post"))
		}
	},
)

export const unlikePost = createAsyncThunk(
	"posts/unlikePost",
	async (postId: string, { dispatch, rejectWithValue }) => {
		try {
			await privateApi.delete(`/posts/${postId}/like`)
			dispatch(decrementLikesCount(postId))
			dispatch(toggleLikedInPostList({ postId, liked: false }))
			return postId
		} catch (error) {
			return rejectWithValue(getAxiosErrorDetail(error, "Failed to unlike post"))
		}
	},
)
export const deletePost = createAsyncThunk(
	"posts/delete",
	async (post: IPostDelete, { dispatch, rejectWithValue }) => {
		try {
			dispatch(loadingPosts(true))
			await privateApi.delete(`/posts/${post.id}`, {
				skipGlobalServerError: true,
			})
			dispatch(deletePostInState(post.id))
			return post.id
		} catch (error) {
			return handlePostMutationError(error, dispatch, rejectWithValue, mapDeletePostApiError)
		} finally {
			dispatch(loadingPosts(false))
		}
	},
)