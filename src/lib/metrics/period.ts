import type { DateRange } from '@/types';

const MS_PER_DAY = 86_400_000;
const DAYS_PER_400_YEARS = 146_097;

function toUtcTimestamp(date: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return Number.NaN;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  // Date.UTC가 0~99년을 1900~1999년으로 해석하므로 윤년 주기인 400년을 이용한다.
  if (year < 100) {
    return Date.UTC(year + 400, month - 1, day) - DAYS_PER_400_YEARS * MS_PER_DAY;
  }

  return Date.UTC(year, month - 1, day);
}

function formatUtcDate(timestamp: number): string {
  const date = new Date(timestamp);
  const year = String(date.getUTCFullYear()).padStart(4, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidDate(s: string): boolean {
  const timestamp = toUtcTimestamp(s);
  return Number.isFinite(timestamp) && formatUtcDate(timestamp) === s;
}

export function compareDates(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function addDays(date: string, days: number): string {
  return formatUtcDate(toUtcTimestamp(date) + days * MS_PER_DAY);
}

export function diffDays(a: string, b: string): number {
  return (toUtcTimestamp(a) - toUtcTimestamp(b)) / MS_PER_DAY;
}

export function dayOfWeek(date: string): number {
  return new Date(toUtcTimestamp(date)).getUTCDay();
}

export function lastCompleteWeek(baseDate: string): DateRange {
  const end = addDays(baseDate, -dayOfWeek(baseDate));
  return { start: addDays(end, -6), end };
}

export function previousWeek(range: DateRange): DateRange {
  return { start: addDays(range.start, -7), end: addDays(range.end, -7) };
}

export function inRange(date: string, range: DateRange): boolean {
  return range.start <= date && date <= range.end;
}
