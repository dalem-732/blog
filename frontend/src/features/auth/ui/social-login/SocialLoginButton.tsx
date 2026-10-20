import { Button } from "@/shared/button"
import { useAppDispatch } from "@/hooks/redux"
import { startSocialLogin } from "../../model/actions"

interface SocialLoginButtonProps {
	provider: "yandex";
	label?: string;
	disabled?: boolean;
}

export const SocialLoginButton = ({
	provider,
	label = "Continue with Yandex",
	disabled = false,
}: SocialLoginButtonProps) => {
	const dispatch = useAppDispatch()

	const handleClick = () => {
		dispatch(startSocialLogin(provider))
	}

	return (
		<Button
			type="button"
			variant="secondary"
			fullWidth
			onClick={handleClick}
			disabled={disabled}
			styles="mt-2 border border-border-gray flex items-center justify-center gap-2"
		>
			{/* Можно добавить SVG-иконку Яндекса */}
			{label}
		</Button>
	)
}