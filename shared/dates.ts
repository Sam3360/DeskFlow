/**
 * Local-date helpers that operate strictly on YYYY-MM-DD strings
 * to prevent UTC timezone shifts across client and server.
 */

export function toDateStr(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function todayStr(): string {
  return toDateStr(new Date());
}

export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function addDays(dateStr: string, days: number): string {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + days);
  return toDateStr(d);
}

export function addMonths(dateStr: string, months: number): string {
  const d = parseLocalDate(dateStr);
  const originalDay = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const daysInTargetMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(originalDay, daysInTargetMonth));
  return toDateStr(d);
}

export function startOfWeek(dateStr: string, weekStartsOn = 1): string {
  const d = parseLocalDate(dateStr);
  const day = d.getDay();
  const diff = (day - weekStartsOn + 7) % 7;
  d.setDate(d.getDate() - diff);
  return toDateStr(d);
}

export function getWeekDates(dateStr: string, weekStartsOn = 1): string[] {
  const start = startOfWeek(dateStr, weekStartsOn);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function getMonthCalendarGrid(year: number, monthIndex: number, weekStartsOn = 1): string[] {
  const firstOfMonth = toDateStr(new Date(year, monthIndex, 1, 12, 0, 0, 0));
  const gridStart = startOfWeek(firstOfMonth, weekStartsOn);
  // 42 cells (6 weeks) gives a consistent calendar grid across all months
  return Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
}

export function isOverdue(dueDate: string | null | undefined, status: string, refDate = todayStr()): boolean {
  if (!dueDate) return false;
  if (status === 'DONE' || status === 'CANCELLED') return false;
  return dueDate < refDate;
}

export type DateFormatPreference = 'MMM_D' | 'D_MMM' | 'ISO' | 'WEEKDAY';

export const DATE_FORMAT_OPTIONS: Array<{
  value: DateFormatPreference;
  label: string;
}> = [
  { value: 'MMM_D', label: 'Dec 1, 2026' },
  { value: 'D_MMM', label: '1 Dec 2026' },
  { value: 'ISO', label: '2026-12-01' },
  { value: 'WEEKDAY', label: 'Tue, Dec 1' },
];

let activeDateFormat: DateFormatPreference = 'MMM_D';

export function setDateFormatPreference(format: string | null | undefined): void {
  activeDateFormat = DATE_FORMAT_OPTIONS.some((o) => o.value === format)
    ? (format as DateFormatPreference)
    : 'MMM_D';
}

export function getDateFormatPreference(): DateFormatPreference {
  return activeDateFormat;
}

/** Formats a YYYY-MM-DD string using the user's chosen date format. */
export function formatDateWithPreference(
  dateStr: string,
  format: DateFormatPreference = activeDateFormat,
  options: { includeRelative?: boolean } = {}
): string {
  const d = parseLocalDate(dateStr);
  const currentYear = new Date().getFullYear();
  const includeYear = d.getFullYear() !== currentYear;
  const yearSuffix = includeYear ? ' ' + String(d.getFullYear()) : '';

  if (format === 'ISO') return dateStr;
  if (format === 'D_MMM') {
    return `${d.getDate()} ${d.toLocaleDateString('en-US', { month: 'short' })}${yearSuffix}`;
  }
  if (format === 'WEEKDAY') {
    return d.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      ...(includeYear ? { year: 'numeric' } : {}),
    });
  }
  if (options.includeRelative === false) {
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      ...(includeYear ? { year: 'numeric' } : {}),
    });
  }
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(includeYear ? { year: 'numeric' } : {}),
  });
}

export function formatDisplayDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '';
  const today = todayStr();
  if (dateStr === today) return 'Today';
  if (dateStr === addDays(today, 1)) return 'Tomorrow';
  if (dateStr === addDays(today, -1)) return 'Yesterday';
  return formatDateWithPreference(dateStr);
}

export type RecurrenceRule = 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY';

const RECURRENCE_STEP_DAYS: Record<Exclude<RecurrenceRule, 'NONE'>, number> = {
  DAILY: 1,
  WEEKLY: 7,
  MONTHLY: 0,
};

/**
 * Returns the due date of the next occurrence of a recurring task.
 * The next date is always strictly after `afterDate` (defaults to today),
 * so a late completion does not immediately create another overdue task.
 * Returns null for non-recurring tasks and for recurring tasks without a due date.
 */
export function nextRecurrenceDate(
  dueDate: string | null | undefined,
  rule: RecurrenceRule | string,
  afterDate: string = todayStr()
): string | null {
  if (!dueDate || rule === 'NONE') return null;
  if (!(rule in RECURRENCE_STEP_DAYS)) return null;

  const type = rule as Exclude<RecurrenceRule, 'NONE'>;
  let next = dueDate;
  let guard = 0;
  do {
    next =
      type === 'MONTHLY'
        ? addMonths(next, 1)
        : addDays(next, RECURRENCE_STEP_DAYS[type]);
    guard += 1;
  } while (next <= afterDate && guard < 1000);
  return next;
}

export function formatTime12h(timeStr: string | null | undefined): string {
  if (!timeStr) return '';
  const [hStr, mStr] = timeStr.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return timeStr;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
}

export function getGreeting(hour = new Date().getHours()): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}
