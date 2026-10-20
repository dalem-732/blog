import LogoIconSvg from "./LogoIcon.svg?react"

interface LogoProps {
	className?: string
	width?: number
	height?: number
}

export const LogoIcon = ({
	className,
	width = 200,
	height = 42,
}: LogoProps) => {
	return <LogoIconSvg className={className} width={width} height={height} />
}
