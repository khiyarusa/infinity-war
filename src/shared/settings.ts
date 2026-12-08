export const EDITABLE_SETTING_KEYS = [
  'upload_group',
  'archive_channel',
  'membership_chat',
  'membership_invite',
  'support_username',
] as const;

export type EditableSettingKey = (typeof EDITABLE_SETTING_KEYS)[number];

export function isEditableSettingKey(value: string): value is EditableSettingKey {
  return (EDITABLE_SETTING_KEYS as readonly string[]).includes(value);
}
