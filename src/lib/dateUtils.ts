/**
 * Local-timezone date helpers for FitMind AI.
 *
 * All user-facing daily logs (healthLogs/{YYYY-MM-DD}, nutritionLogs.date,
 * workouts.date) use the user's local calendar date rather than UTC so that
 * evening/early-morning activity never shifts across calendar days.
 */

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_SHORT_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Returns YYYY-MM-DD in the user's local timezone. */
export function getLocalDateIso(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function isValidIsoDate(val?: string | null): val is string {
  if (!val || !ISO_DATE_RE.test(val)) return false;
  const [y, m, d] = val.split('-').map(Number);
  const parsed = new Date(y, m - 1, d, 12, 0, 0);
  return (
    parsed.getFullYear() === y &&
    parsed.getMonth() === m - 1 &&
    parsed.getDate() === d
  );
}

/** Parses YYYY-MM-DD into a local noon Date to avoid DST midnight boundary bugs. */
export function parseLocalDateIso(dateIso: string): Date {
  if (!isValidIsoDate(dateIso)) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
  }
  const [y, m, d] = dateIso.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

/** Shifts a local YYYY-MM-DD date by deltaDays (positive or negative). */
export function addDaysLocalIso(dateIso: string, deltaDays: number): string {
  const base = parseLocalDateIso(dateIso);
  base.setDate(base.getDate() + deltaDays);
  return getLocalDateIso(base);
}

/** Returns short weekday label ('Mon', 'Tue', ...) for a local YYYY-MM-DD date. */
export function getDayShortFromLocalIso(dateIso: string): string {
  return DAY_SHORT_NAMES[parseLocalDateIso(dateIso).getDay()];
}

/** Returns an ascending list of the last `days` local YYYY-MM-DD dates ending on `endDateIso`. */
export function getPastLocalDateIsos(
  days: number,
  endDateIso: string = getLocalDateIso()
): string[] {
  const safeDays = Math.max(1, Math.min(90, Math.round(days)));
  const out: string[] = [];
  for (let offset = safeDays - 1; offset >= 0; offset -= 1) {
    out.push(addDaysLocalIso(endDateIso, -offset));
  }
  return out;
}

/** Formats a readable local time label such as "08:30 AM". */
export function formatLocalTimeLabel(date: Date = new Date()): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/** Formats a friendly local date label such as "Today", "Yesterday", or "Tue, Dec 15". */
export function formatFriendlyDateLabel(
  dateIso: string,
  todayIso: string = getLocalDateIso()
): string {
  if (dateIso === todayIso) return 'Today';
  if (dateIso === addDaysLocalIso(todayIso, -1)) return 'Yesterday';
  const parsed = parseLocalDateIso(dateIso);
  return parsed.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}
