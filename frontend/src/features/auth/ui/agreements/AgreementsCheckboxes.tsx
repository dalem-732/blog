import { Checkbox } from "@/shared/checkbox"
import { useFormContext } from "react-hook-form"
import { VALIDATE_AGREEMENT, VALIDATE_AGREEMENT_REQUIRED } from "../../model/validation"

export const AgreementsCheckboxes = () => {
	const { register, formState: { errors } } = useFormContext()

	return (
		<div className="flex flex-col gap-2">
			<div className="flex flex-col gap-1">
				<Checkbox
					{...register("privacy_policy", VALIDATE_AGREEMENT)}
					checkbox="CircleCheckbox"
					label={(
						<p className="text-[#A3A3A3] text-[11px] lg:text-[14px]">
							I agree to the{" "}
							<a href="/privacy" className="text-blue-600" target="_blank" rel="noopener noreferrer">
								Privacy Policy
							</a>
						</p>
					)}
				/>
				{errors.privacy_policy && <div className="text-red-700">{String(errors.privacy_policy.message)}</div>}
			</div>
			<div className="flex flex-col gap-1">
				<Checkbox
					{...register("data_processing", VALIDATE_AGREEMENT_REQUIRED)}
					checkbox="CircleCheckbox"
					label={(
						<p className="text-[#A3A3A3] text-[11px] lg:text-[14px]">
							I agree to the{" "}
							<a href="/terms" className="text-blue-600" target="_blank" rel="noopener noreferrer">
								Terms of Service
							</a>
						</p>
					)}
				/>
				{errors.data_processing && <div className="text-red-700">{String(errors.data_processing.message)}</div>}
			</div>
		</div>
	)
}