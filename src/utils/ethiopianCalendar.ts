export interface EthiopianDateParts {
  year: number;
  month: number; // 1..13
  day: number; // 1..30 (or 1..5 / 1..6 for month 13)
}

export interface EthiopianMonthInfo {
  number: number;
  english: string;
  amharic: string;
}

export const ETHIOPIAN_MONTHS: EthiopianMonthInfo[] = [
  { number: 1, english: 'Meskerem', amharic: 'መስከረም' },
  { number: 2, english: 'Tikimt', amharic: 'ጥቅምት' },
  { number: 3, english: 'Hidar', amharic: 'ኅዳር' },
  { number: 4, english: 'Tahsas', amharic: 'ታኅሣሥ' },
  { number: 5, english: 'Tir', amharic: 'ጥር' },
  { number: 6, english: 'Yekatit', amharic: 'የካቲት' },
  { number: 7, english: 'Megabit', amharic: 'መጋቢት' },
  { number: 8, english: 'Miazia', amharic: 'ሚያዝያ' },
  { number: 9, english: 'Ginbot', amharic: 'ግንቦት' },
  { number: 10, english: 'Sene', amharic: 'ሰኔ' },
  { number: 11, english: 'Hamle', amharic: 'ሐምሌ' },
  { number: 12, english: 'Nehase', amharic: 'ነሐሴ' },
  { number: 13, english: 'Pagume', amharic: 'ጳጉሜን' },
];

// Ethiopic calendar year-0 epoch JDN (verified 0-mismatch against ICU ethiopic calendar)
const ETHIOPIC_JD_OFFSET = 1723856;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function pad4(n: number): string {
  return String(n).padStart(4, '0');
}

export function isEthiopianLeapYear(etYear: number): boolean {
  return ((etYear % 4) + 4) % 4 === 3;
}

export function getEthiopianMonthMaxDays(etYear: number, etMonth: number): number {
  if (etMonth < 1 || etMonth > 13) return 30;
  if (etMonth === 13) {
    return isEthiopianLeapYear(etYear) ? 6 : 5;
  }
  return 30;
}

function isValidGregorianDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (year < 1800 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function gregorianToJdn(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const yy = year + 4800 - a;
  const mm = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * mm + 2) / 5) +
    365 * yy +
    Math.floor(yy / 4) -
    Math.floor(yy / 100) +
    Math.floor(yy / 400) -
    32045
  );
}

function jdnToGregorian(jdn: number): { year: number; month: number; day: number } {
  const a = jdn + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = 100 * b + d - 4800 + Math.floor(m / 10);
  return { year, month, day };
}

function jdnToEthiopic(jdn: number): EthiopianDateParts {
  const r = (jdn - ETHIOPIC_JD_OFFSET) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  const year =
    4 * Math.floor((jdn - ETHIOPIC_JD_OFFSET) / 1461) +
    Math.floor(r / 365) -
    Math.floor(r / 1460);
  const month = Math.floor(n / 30) + 1;
  const day = (n % 30) + 1;
  return { year, month, day };
}

function ethiopicToJdn(year: number, month: number, day: number): number {
  return ETHIOPIC_JD_OFFSET + 365 * year + Math.floor(year / 4) + 30 * (month - 1) + day - 1;
}

export function extractIsoDatePart(raw?: string): string {
  const text = String(raw || '').trim();
  if (!text) return '';
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(text);
  if (match) {
    return match[1];
  }
  const parsed = Date.parse(text);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return '';
}

export function gcToEc(gcDateString?: string): EthiopianDateParts | null {
  const iso = extractIsoDatePart(gcDateString);
  if (!iso) return null;
  const [yStr, mStr, dStr] = iso.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (!isValidGregorianDate(year, month, day)) return null;
  const jdn = gregorianToJdn(year, month, day);
  return jdnToEthiopic(jdn);
}

export function ecToGc(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }
  if (year < 1700 || year > 2200 || month < 1 || month > 13) return null;
  const maxDay = getEthiopianMonthMaxDays(year, month);
  if (day < 1 || day > maxDay) return null;
  const jdn = ethiopicToJdn(year, month, day);
  const gc = jdnToGregorian(jdn);
  return `${pad4(gc.year)}-${pad2(gc.month)}-${pad2(gc.day)}`;
}

export function getEthiopianMonthLabel(month: number): EthiopianMonthInfo | undefined {
  return ETHIOPIAN_MONTHS.find((m) => m.number === month);
}

/**
 * Formats an Ethiopian date as "ኅዳር 24, 2019 EC" (or "2019-03-24 EC" when numericOnly=true).
 */
export function formatEcDate(
  gcDateString?: string,
  options?: { numericOnly?: boolean; includeIso?: boolean }
): string {
  const ec = gcToEc(gcDateString);
  if (!ec) return '';
  const numeric = `${pad4(ec.year)}-${pad2(ec.month)}-${pad2(ec.day)} EC`;
  if (options?.numericOnly) return numeric;
  const monthInfo = getEthiopianMonthLabel(ec.month);
  const named = monthInfo
    ? `${monthInfo.amharic} (${monthInfo.english}) ${ec.day}, ${ec.year} EC`
    : numeric;
  return options?.includeIso ? `${named} (${numeric})` : named;
}

/**
 * Formats an Ethiopian date as "22-03-2019 ዓ.ም" (or "22-03-2019 EC" when amharicSuffix=false).
 */
export function formatNumericEcDate(
  gcDateString?: string,
  options?: { amharicSuffix?: boolean; fallback?: string }
): string {
  const ec = gcToEc(gcDateString);
  if (!ec) {
    return String(gcDateString || '').trim() || options?.fallback || '—';
  }
  const suffix = options?.amharicSuffix === false ? 'EC' : 'ዓ.ም';
  return `${pad2(ec.day)}-${pad2(ec.month)}-${pad4(ec.year)} ${suffix}`;
}

/**
 * Compact dual-calendar readout: "2026-12-03 GC · ኅዳር 24, 2019 EC"
 */
export function formatDualDate(
  gcDateString?: string,
  options?: { compact?: boolean; fallback?: string }
): string {
  const raw = String(gcDateString || '').trim();
  const iso = extractIsoDatePart(raw);
  const ec = gcToEc(iso);
  if (!iso || !ec) {
    return raw || options?.fallback || '—';
  }
  const monthInfo = getEthiopianMonthLabel(ec.month);
  if (options?.compact) {
    const shortEc = monthInfo
      ? `${monthInfo.amharic} ${ec.day}, ${ec.year} EC`
      : `${pad4(ec.year)}-${pad2(ec.month)}-${pad2(ec.day)} EC`;
    return `${iso} GC · ${shortEc}`;
  }
  const ecDisplay = monthInfo
    ? `${monthInfo.amharic} (${monthInfo.english}) ${ec.day}, ${ec.year} EC`
    : `${pad4(ec.year)}-${pad2(ec.month)}-${pad2(ec.day)} EC`;
  return `${iso} GC · ${ecDisplay}`;
}

export type CalendarDateFormat = 'both' | 'ec' | 'gc';

export function normalizeCalendarDateFormat(
  value: unknown,
  fallback: CalendarDateFormat = 'both'
): CalendarDateFormat {
  const normalized = String(value || '').trim().toLowerCase();
  if (normalized === 'ec' || normalized === 'gc' || normalized === 'both') {
    return normalized;
  }
  return fallback;
}

/**
 * Formats a date string according to the selected calendar preference:
 * - 'both' (default): "2026-12-07 GC · ኅዳር 28, 2019 EC"
 * - 'ec': "ኅዳር 28 ቀን 2019 ዓ.ም." (when amharicEc=true) or "ኅዳር 28, 2019 EC"
 * - 'gc': "2026-12-07 GC"
 */
export function formatDateByPreference(
  dateString?: string,
  format: CalendarDateFormat = 'both',
  options?: { compact?: boolean; amharicEc?: boolean; fallback?: string }
): string {
  const raw = String(dateString || '').trim();
  const iso = extractIsoDatePart(raw);
  const ec = gcToEc(iso);
  if (!iso || !ec) {
    return raw || options?.fallback || '—';
  }
  if (format === 'gc') {
    return `${iso} GC`;
  }
  const monthInfo = getEthiopianMonthLabel(ec.month);
  if (format === 'ec') {
    if (options?.amharicEc) {
      return monthInfo
        ? `${monthInfo.amharic} ${ec.day} ቀን ${ec.year} ዓ.ም.`
        : `${pad4(ec.year)}-${pad2(ec.month)}-${pad2(ec.day)} ዓ.ም.`;
    }
    return monthInfo
      ? `${monthInfo.amharic} ${ec.day}, ${ec.year} EC`
      : `${pad4(ec.year)}-${pad2(ec.month)}-${pad2(ec.day)} EC`;
  }
  return formatDualDate(raw, {
    compact: options?.compact,
    fallback: options?.fallback,
  });
}

/**
 * Formats a timestamp such as "2026-12-03 09:42 EAT" with its Ethiopian Calendar date appended.
 */
export function formatTimestampWithEc(timestamp?: string): string {
  const raw = String(timestamp || '').trim();
  if (!raw) return '—';
  const ec = gcToEc(raw);
  if (!ec) return raw;
  const monthInfo = getEthiopianMonthLabel(ec.month);
  const ecShort = monthInfo
    ? `${monthInfo.amharic} ${ec.day}, ${ec.year} EC`
    : `${pad4(ec.year)}-${pad2(ec.month)}-${pad2(ec.day)} EC`;
  return `${raw} (GC) · ${ecShort}`;
}
