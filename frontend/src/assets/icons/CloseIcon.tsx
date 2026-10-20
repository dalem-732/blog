// src/assets/icons/CloseIcon.tsx
import type { SVGProps } from "react"

export const CloseIcon = (props: SVGProps<SVGSVGElement>) => (
	<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" viewBox="0 0 24 24" {...props}>
		<g stroke="#727072" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
			clipPath="url(#close-icon-clip)"
		>
			<path d="M22 2 2 22M2 2l20 20" />
		</g>
		<defs>
			<clipPath id="close-icon-clip">
				<path fill="#fff" d="M2 2h20v20H2z" />
			</clipPath>
		</defs>
	</svg>
)