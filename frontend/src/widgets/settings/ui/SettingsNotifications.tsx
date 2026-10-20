import { Checkbox } from "@/shared/checkbox"
import type { IUserSettings } from "@/entities/user-settings"

type SettingsNotificationsProps = {
	settings: IUserSettings
	onChange: (patch: Partial<IUserSettings>) => void
}

export const SettingsNotifications = ({ settings, onChange }: SettingsNotificationsProps) => {
	return (
		<div className="w-50">
			<h3 className="mb-4">Notifications</h3>
			<div className="flex flex-col gap-4.5 text-sm">
				<Checkbox
					checkbox="SquareCheckbox"
					label="Chat Notifications"
					checked={settings.chatNotifications}
					onChange={(event) => onChange({ chatNotifications: event.target.checked })}
				/>
				<Checkbox
					checkbox="SquareCheckbox"
					label="Like Notifications"
					checked={settings.likeNotifications}
					onChange={(event) => onChange({ likeNotifications: event.target.checked })}
				/>
				<Checkbox
					checkbox="SquareCheckbox"
					label="Push Notifications"
					checked={settings.pushNotifications}
					onChange={(event) => onChange({ pushNotifications: event.target.checked })}
				/>
			</div>
		</div>
	)
}
