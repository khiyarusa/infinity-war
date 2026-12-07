import { ValidationError } from './errors.js';

const STAT_MIN = 1;
const STAT_MAX = 100;
const NAME_MIN = 2;
const NAME_MAX = 80;

/**
 * Card names are intentionally not unique at the database level (an admin may
 * explicitly confirm duplicates), so duplicate checks rely on a stable
 * normalized representation instead of raw user input.
 */
export function normalizeCardName(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/\p{Cc}/gu, ' ')
    .replace(/\p{Cf}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function validateCardName(value: string): string {
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (trimmed.length < NAME_MIN || trimmed.length > NAME_MAX) {
    throw new ValidationError(
      `Card name must be between ${NAME_MIN} and ${NAME_MAX} characters`,
      `نام کاراکتر باید بین ${NAME_MIN} تا ${NAME_MAX} نویسه باشد.`,
    );
  }
  return trimmed;
}

export function parseCardStat(value: string, label: string): number {
  const trimmed = value.trim();
  if (!/^\d{1,3}$/.test(trimmed)) {
    throw new ValidationError(
      `${label} must be an integer between ${STAT_MIN} and ${STAT_MAX}`,
      `مقدار ${label} باید یک عدد صحیح بین ${STAT_MIN} تا ${STAT_MAX} باشد.`,
    );
  }
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < STAT_MIN || parsed > STAT_MAX) {
    throw new ValidationError(
      `${label} must be an integer between ${STAT_MIN} and ${STAT_MAX}`,
      `مقدار ${label} باید یک عدد صحیح بین ${STAT_MIN} تا ${STAT_MAX} باشد.`,
    );
  }
  return parsed;
}

export function assertStatValue(value: number, label: string): void {
  if (!Number.isInteger(value) || value < STAT_MIN || value > STAT_MAX) {
    throw new ValidationError(
      `${label} must be an integer between ${STAT_MIN} and ${STAT_MAX}`,
      `مقدار ${label} باید یک عدد صحیح بین ${STAT_MIN} تا ${STAT_MAX} باشد.`,
    );
  }
}

export function parseNumericId(value: string | undefined): number {
  if (!value || !/^\d+$/.test(value)) {
    throw new ValidationError('Expected a numeric identifier');
  }
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new ValidationError('Identifier is outside the safe range');
  }
  return id;
}

export function isNumericId(value: string | undefined): boolean {
  if (!value || !/^\d+$/.test(value)) return false;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0;
}

export const CARD_STAT_MIN = STAT_MIN;
export const CARD_STAT_MAX = STAT_MAX;
