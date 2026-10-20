import {
	forwardRef,
	lazy,
	Suspense,
	useImperativeHandle,
	useRef,
} from "react"
import type { ComponentProps } from "react"
import type EasyMDE from "easymde"
import type SimpleMDEType from "react-simplemde-editor"
import "easymde/dist/easymde.min.css"
import "./post-markdown-editor.css"

const LazySimpleMDE = lazy(() => import("react-simplemde-editor"))

export type PostMarkdownEditorProps = ComponentProps<typeof SimpleMDEType>

export type PostMarkdownEditorHandle = {
	getValue: () => string
}

export const PostMarkdownEditor = forwardRef<PostMarkdownEditorHandle, PostMarkdownEditorProps>(
	function PostMarkdownEditor({ getMdeInstance, value, ...props }, ref) {
		const mdeRef = useRef<EasyMDE | null>(null)

		useImperativeHandle(
			ref,
			() => ({
				getValue: () => mdeRef.current?.value() ?? value ?? "",
			}),
			[value],
		)

		return (
			<div className="post-markdown-editor w-full min-w-0 max-w-full">
				<Suspense
					fallback={(
						<div className="py-8 text-center text-text-secondary text-sm">
							Loading editor...
						</div>
					)}
				>
					<LazySimpleMDE
						{...props}
						value={value}
						getMdeInstance={(instance) => {
							mdeRef.current = instance
							getMdeInstance?.(instance)
						}}
					/>
				</Suspense>
			</div>
		)
	},
)
