// src/features/auth/ui/social-buttons/SocialAuthButtons.tsx
import { Button } from "@/shared/button"
import { VkIcon } from "@/assets/icons"

interface SocialAuthButtonsProps {
	onYandexClick: () => void
	onVKClick: () => void
	isLoading?: boolean
	disabled?: boolean
}

export const SocialAuthButtons = ({
	onYandexClick,
	onVKClick,
	isLoading,
	disabled,
}: SocialAuthButtonsProps) => {
	const isDisabled = Boolean(isLoading || disabled)

	return (
		<div className="flex flex-wrap gap-4 justify-center">
			<Button
				variant="primary"
				onClick={onYandexClick}
				disabled={isDisabled}
				styles="flex items-center justify-center gap-2"
			>
				<span className="text-lg font-bold">Я</span> Yandex
			</Button>
			<Button
				variant="primary"
				onClick={onVKClick}
				disabled={isDisabled}
				styles="flex items-center justify-center gap-2"
			>
				<VkIcon className="w-5 h-5" />
				VK
			</Button>
		</div>
	)
}