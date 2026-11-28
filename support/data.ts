let counter = 0;

/** Unique per call, even within one millisecond or across parallel workers. */
export function uid(prefix = 'E2E'): string {
  counter += 1;
  const worker = process.env['TEST_PARALLEL_INDEX'] ?? '0';
  return `${prefix}-${Date.now().toString(36).toUpperCase()}${worker}${counter}`;
}

/** Time zone of the books; the API and the UI both file "today" under this zone's calendar day. */
const BUSINESS_TIME_ZONE = 'Asia/Kolkata';
const businessDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: BUSINESS_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** yyyy-mm-dd in the business time zone (IST), offset by whole days. */
export function isoDate(offsetDays = 0): string {
  return businessDay.format(new Date(Date.now() + offsetDays * 86_400_000));
}

/**
 * True while the IST calendar day is ahead of the UTC day (00:00-05:30 IST). Screens and endpoints that
 * still use the UTC/browser date (not the business date) disagree with isoDate() then.
 */
export function istDayAheadOfUtc(): boolean {
  return isoDate(0) !== new Date().toISOString().slice(0, 10);
}

/** Rounds to 2 decimals the way money is shown, avoiding float drift in expectations. */
export function money(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Parses "₹1,23,456.70" / "1,234.50 Dr" style cell text into a number. */
export function parseMoney(text: string): number {
  const cleaned = text.replace(/[^0-9.\-]/g, '');
  return cleaned ? Number(cleaned) : 0;
}

/** Tamil Nadu supplier/customer state: the API returns the GST code ('33') on some environments and 'TN' on others. */
export const isTamilNadu = (stateCode?: string | null): boolean => stateCode === '33' || stateCode === 'TN';
