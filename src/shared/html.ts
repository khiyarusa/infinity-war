export function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export function displayName(user: { first_name: string; last_name?: string | null }): string {
  const name = [user.first_name, user.last_name ?? ''].filter(Boolean).join(' ').trim();
  return name || 'Duelist';
}

export function safeDisplayName(value: string | null | undefined): string {
  const trimmed = value?.trim();
  return escapeHtml(trimmed ? trimmed : 'Duelist');
}

export function truncate(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, Math.max(0, maxLength - 1))}…`;
}
