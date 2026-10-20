import { FormProvider, useForm, useWatch } from "react-hook-form"
import { AgreementsCheckboxes } from "../agreements/AgreementsCheckboxes"
import { SocialAuthButtons } from "./SocialAuthButtons"

interface SocialAuthSectionProps {
	onYandexClick: () => void
	onVKClick: () => void
	isLoading?: boolean
	showAgreements?: boolean
}

export const SocialAuthSection = ({
	onYandexClick,
	onVKClick,
	isLoading,
	showAgreements = true,
}: SocialAuthSectionProps) => {
	const methods = useForm<{ privacy_policy: boolean; data_processing: boolean }>({
		defaultValues: { privacy_policy: false, data_processing: false },
		mode: "onChange",
	})

	const privacyPolicy = useWatch({ control: methods.control, name: "privacy_policy" })
	const dataProcessing = useWatch({ control: methods.control, name: "data_processing" })
	const agreementsAccepted = Boolean(privacyPolicy && dataProcessing)
	const socialDisabled = showAgreements && !agreementsAccepted

	const handleSocialClick = (provider: "yandex" | "vk") => {
		if (socialDisabled) return
		if (provider === "yandex") onYandexClick()
		else onVKClick()
	}

	return (
		<FormProvider {...methods}>
			<div className="flex flex-col gap-3 w-full">
				<div className="relative flex items-center justify-center">
					<span className="relative z-10 bg-white px-4 text-sm text-text-secondary">
						or continue with
					</span>
					<div className="absolute inset-0 flex items-center border-b border-dividing-line" />
				</div>
				<SocialAuthButtons
					onYandexClick={() => handleSocialClick("yandex")}
					onVKClick={() => handleSocialClick("vk")}
					isLoading={isLoading}
					disabled={socialDisabled}
				/>
				{showAgreements && <AgreementsCheckboxes />}
			</div>
		</FormProvider>
	)
}
