import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  formatDateWithPreference,
  getMonthCalendarGrid,
  getWeekDates,
  isOverdue,
  nextRecurrenceDate,
} from './dates.js';

describe('shared/dates', () => {
  it('adds days cleanly across month boundaries without timezone drift', () => {
    expect(addDays('2026-01-30', 3)).toBe('2026-02-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('adds months clamping end-of-month dates', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
  });

  it('generates 7-day week starting Monday or Sunday', () => {
    const monWeek = getWeekDates('2026-12-02', 1); // Wednesday
    expect(monWeek).toHaveLength(7);
    expect(monWeek[0]).toBe('2026-11-30');
    expect(monWeek[6]).toBe('2026-12-06');

    const sunWeek = getWeekDates('2026-12-02', 0);
    expect(sunWeek[0]).toBe('2026-11-29');
    expect(sunWeek[6]).toBe('2026-12-05');
  });

  it('builds a 42-cell month calendar grid', () => {
    const grid = getMonthCalendarGrid(2026, 11, 1); // Dec 2026
    expect(grid).toHaveLength(42);
    expect(grid).toContain('2026-12-01');
    expect(grid).toContain('2026-12-31');
  });

  it('detects overdue status accurately', () => {
    expect(isOverdue('2026-11-30', 'TODO', '2026-12-01')).toBe(true);
    expect(isOverdue('2026-12-01', 'TODO', '2026-12-01')).toBe(false);
    expect(isOverdue('2026-11-30', 'DONE', '2026-12-01')).toBe(false);
    expect(isOverdue('2026-11-30', 'CANCELLED', '2026-12-01')).toBe(false);
    expect(isOverdue(null, 'TODO', '2026-12-01')).toBe(false);
  });

  it('calculates the next recurrence from the previous occurrence', () => {
    expect(nextRecurrenceDate('2026-12-01', 'DAILY', '2026-12-01')).toBe('2026-12-02');
    expect(nextRecurrenceDate('2026-12-01', 'WEEKLY', '2026-12-01')).toBe('2026-12-08');
    expect(nextRecurrenceDate('2026-01-31', 'MONTHLY', '2026-01-31')).toBe('2026-02-28');
    expect(nextRecurrenceDate('2026-12-01', 'NONE', '2026-12-01')).toBeNull();
    expect(nextRecurrenceDate(null, 'WEEKLY', '2026-12-01')).toBeNull();
  });

  it('skips occurrences that are already in the past after late completion', () => {
    expect(nextRecurrenceDate('2026-11-01', 'DAILY', '2026-12-01')).toBe('2026-12-02');
    expect(nextRecurrenceDate('2026-11-02', 'WEEKLY', '2026-12-01')).toBe('2026-12-07');
    expect(nextRecurrenceDate('2026-11-01', 'MONTHLY', '2026-12-01')).toBe('2027-01-01');
  });

  it('formats dates using the selected preference', () => {
    expect(formatDateWithPreference('2026-12-05', 'MMM_D')).toBe('Dec 5');
    expect(formatDateWithPreference('2026-12-05', 'D_MMM')).toBe('5 Dec');
    expect(formatDateWithPreference('2026-12-05', 'ISO')).toBe('2026-12-05');
    expect(formatDateWithPreference('2026-12-05', 'WEEKDAY')).toBe('Sat, Dec 5');
  });
});
