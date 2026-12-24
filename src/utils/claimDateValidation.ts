export interface ClaimDateValidationResult {
  ok: boolean;
  reason?:
    | 'missing_accident_date'
    | 'invalid_accident_date'
    | 'missing_notification_date'
    | 'invalid_notification_date'
    | 'notification_before_accident';
  message?: string;
  notificationDate?: string;
  accidentDate?: string;
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/;

/**
 * Normalizes and validates a `YYYY-MM-DD` (or ISO timestamp prefix) date string.
 * Returns `''` if empty or not a real calendar date.
 */
export function normalizeIsoDateOnly(raw?: string | null): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const match = ISO_DATE_RE.exec(trimmed);
  if (!match) return '';

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 1900 ||
    year > 2150 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return '';
  }

  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() + 1 !== month ||
    utc.getUTCDate() !== day
  ) {
    return '';
  }

  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Enforces that Claim Notification Date is valid and never earlier than Accident Date.
 */
export function validateNotificationAndAccidentDates(
  notificationDate?: string | null,
  accidentDate?: string | null
): ClaimDateValidationResult {
  const rawAccident = String(accidentDate || '').trim();
  if (!rawAccident) {
    return {
      ok: false,
      reason: 'missing_accident_date',
      message: 'Accident date is required.',
    };
  }
  const normalizedAccident = normalizeIsoDateOnly(rawAccident);
  if (!normalizedAccident) {
    return {
      ok: false,
      reason: 'invalid_accident_date',
      message: 'Please enter a valid Accident Date.',
    };
  }

  const rawNotification = String(notificationDate || '').trim();
  if (!rawNotification) {
    return {
      ok: false,
      reason: 'missing_notification_date',
      message: 'Claim Notification Date is required.',
    };
  }
  const normalizedNotification = normalizeIsoDateOnly(rawNotification);
  if (!normalizedNotification) {
    return {
      ok: false,
      reason: 'invalid_notification_date',
      message: 'Please enter a valid Claim Notification Date.',
    };
  }

  if (normalizedNotification < normalizedAccident) {
    return {
      ok: false,
      reason: 'notification_before_accident',
      message: 'Claim Notification Date cannot be earlier than the Accident Date.',
    };
  }

  return {
    ok: true,
    notificationDate: normalizedNotification,
    accidentDate: normalizedAccident,
  };
}
