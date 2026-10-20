// Тип для создания (то, что отправляем на сервер)
export interface IPostCreate {
	title: string
	content: string
	image_urls?: string[]
}

export interface ISavePostDraftPayload extends IPostCreate {
	id?: string
}

// Тип для обновления (то, что отправляем на сервер)
export interface IPostUpdate extends IPostCreate {
	id: string; 
	is_published?: boolean
}

export interface IPostDelete {
	id: string
}

// Тип для отрисовки (то, что приходит с сервера)
export interface IPostShort {
	id: string
	title: string
	preview: string
	author_username: string
	author_avatar: string
	published_at: string
	comments_count: number
	saves_count?: number
	image_urls?: string[]
	is_saved?: boolean;
	likes_count: number;
	is_liked: boolean;
}

// То, что приходит при детальном просмотре или создании (полный объект)
export interface IPostFull extends IPostShort {
	content: string
	author_id: string
	image_urls: string[]
	is_published: boolean
	updated_at: string
}

export interface IPostListPageResponse {
	items: IPostShort[]
	total: number
}

export interface IPostListQueryParams {
	skip: number
	limit: number
	search?: string
	sort?: string
	popular?: boolean
	published_from?: string
	published_to?: string
	updated_from?: string
	updated_to?: string
}

// Тип для начального состояния 
export interface IPostState {
	posts: IPostShort[]
	feedTotal: number
	isLoading: boolean
	error: string | null
	profilePosts: IPostShort[]
	profileTotal: number
	profileIsLoading: boolean
	profileError: string | null
	savedPosts: IPostShort[]
	savedTotal: number
	savedIsLoading: boolean
	savedError: string | null
	editPost: IPostFull | null
	editPostLoading: boolean
	editPostError: string | null
	editPostErrorStatus: number | null
}
