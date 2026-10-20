import { Children, Fragment, createElement, type ReactNode } from "react"
import type { Components } from "react-markdown"
import { parseHashtags } from "../model/parseHashtags"
import { HashtagLink } from "./HashtagLink"

const BLOCK_CLASS = {
	p: "mb-3 last:mb-0 leading-6",
	h1: "mb-3 text-2xl font-secondary text-text-primary",
	h2: "mb-3 text-xl font-secondary text-text-primary",
	h3: "mb-2 text-lg font-secondary text-text-primary",
	li: "mb-1",
	blockquote: "mb-3 border-l-4 border-dividing-line pl-3 text-text-secondary",
} as const

type BlockTag = keyof typeof BLOCK_CLASS

type MarkdownChildrenComponent = (props: { children?: ReactNode }) => ReactNode

const linkifyNode = (node: ReactNode, keyPrefix: string): ReactNode => {
	if (typeof node === "string") {
		const segments = parseHashtags(node)
		return segments.map((segment, index) =>
			segment.type === "hashtag"
				? (
					<HashtagLink key={`${keyPrefix}-${index}`} tag={segment.tag} />
				)
				: (
					<Fragment key={`${keyPrefix}-${index}`}>{segment.value}</Fragment>
				),
		)
	}

	if (Array.isArray(node)) {
		return node.map((child, index) => linkifyNode(child, `${keyPrefix}-${index}`))
	}

	return node
}

const linkifyChildren = (children: ReactNode): ReactNode =>
	Children.toArray(children).map((child, index) => linkifyNode(child, String(index)))

const withMarkdownChildren = (
	render: (content: ReactNode) => ReactNode,
	linkify = false,
): MarkdownChildrenComponent =>
	({ children }) => render(linkify ? linkifyChildren(children) : children)

const blockComponent = (tag: BlockTag, linkify: boolean): MarkdownChildrenComponent =>
	withMarkdownChildren(
		(content) => createElement(tag, { className: BLOCK_CLASS[tag] }, content),
		linkify,
	)

const staticComponents: Components = {
	ul: ({ children }) => <ul className="mb-3 list-disc pl-5">{children}</ul>,
	ol: ({ children }) => <ol className="mb-3 list-decimal pl-5">{children}</ol>,
	a: ({ children, href }) => (
		<a href={href} className="text-brand hover:underline" target="_blank" rel="noreferrer noopener">
			{children}
		</a>
	),
	code: ({ children }) => <code className="rounded bg-[#78788029] px-1 py-0.5 text-sm">{children}</code>,
	del: ({ children }) => <del>{children}</del>,
}

const buildBlockComponents = (linkify: boolean): Pick<Components, BlockTag> => ({
	p: blockComponent("p", linkify),
	h1: blockComponent("h1", linkify),
	h2: blockComponent("h2", linkify),
	h3: blockComponent("h3", linkify),
	li: blockComponent("li", linkify),
	blockquote: blockComponent("blockquote", linkify),
})

export const baseMarkdownComponents: Components = {
	...buildBlockComponents(false),
	...staticComponents,
}

export const hashtagMarkdownComponents: Components = {
	...buildBlockComponents(true),
	...staticComponents,
	em: withMarkdownChildren((content) => <em>{content}</em>, true),
	strong: withMarkdownChildren((content) => <strong>{content}</strong>, true),
}
