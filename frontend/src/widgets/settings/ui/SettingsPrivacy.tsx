import { Accordion } from "@/shared/accordion/Accordion"
import { Checkbox } from "@/shared/checkbox"
import { Input } from "@/shared/input"
import { PlusIcon } from "@/assets/icons"
import type { IUserSettings } from "@/entities/user-settings"

type SettingsPrivacyProps = {
	settings: IUserSettings
	onChange: (patch: Partial<IUserSettings>) => void
}

export const SettingsPrivacy = ({ settings, onChange }: SettingsPrivacyProps) => {
	return (
		/* Секция Privacy */
		<div className="w-50 flex flex-col">
			<h3 className="mb-4">Privacy</h3>
			<div className="text-sm">
				<Checkbox
					checkbox="SquareCheckbox"
					label="Hide Online Status"
					checked={settings.hideOnlineStatus}
					onChange={(event) => onChange({ hideOnlineStatus: event.target.checked })}
				/>
				<Accordion className="mt-4" title="Blocked Users">
					<div className="text-sm">
						<p className="w-62.5 lg:w-85">They won't see your posts or be able to message you.</p>
						{/* список пользоватлей */}
						<div className="mt-2 lg:w-82">
							<Input
								type="text"
								name="Add account"
								placeholder="Add account"
								value={settings.blockedUsers.join(", ")}
								onChange={(event) =>
									onChange({
										blockedUsers: event.target.value
											.split(",")
											.map((item) => item.trim())
											.filter(Boolean),
									})
								}
								rightIcon={<PlusIcon />}
							/>
						</div>
					</div>
				</Accordion>
			</div>
		</div>
	)
}
