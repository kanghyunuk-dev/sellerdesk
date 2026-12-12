import { isValidDate } from '@/lib/metrics/period';
import type { DateRange } from '@/types';

export const DASH = '—';

export type ChangeTone = 'positive' | 'negative' | 'neutral';

export interface ChangeArrow {
  text: string;
  tone: ChangeTone;
  direction: 'increase' | 'decrease' | null;
  magnitude: string;
}

const integerFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const usdFormatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const percentFormatter = new Intl.NumberFormat('en-US', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const zeroPercent = percentFormatter.format(0);
const decimalFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function isFiniteNumber(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function formatKrw(v: number | null | undefined): string {
  return isFiniteNumber(v) ? `${integerFormatter.format(v)}원` : DASH;
}

export function formatManwon(v: number | null | undefined): string {
  if (!isFiniteNumber(v)) return DASH;
  const manwon = integerFormatter.format(v / 10_000);
  return manwon === '0' || manwon === '-0' ? '0' : `${manwon}만`;
}

export function formatUsd(v: number | null | undefined): string {
  return isFiniteNumber(v) ? usdFormatter.format(v) : DASH;
}

export function formatPercent(rate: number | null | undefined): string {
  if (!isFiniteNumber(rate)) return DASH;
  const formatted = percentFormatter.format(rate);
  return formatted === `-${zeroPercent}` ? zeroPercent : formatted;
}

export function formatDays(v: number | null | undefined): string {
  if (!isFiniteNumber(v)) return DASH;
  if (v > 0 && v < 1) return '1일 미만';
  return `${integerFormatter.format(Math.floor(v))}일`;
}

export function formatInt(v: number | null | undefined): string {
  return isFiniteNumber(v) ? integerFormatter.format(v) : DASH;
}

export function formatDecimal1(v: number | null | undefined): string {
  return isFiniteNumber(v) ? decimalFormatter.format(v) : DASH;
}

export function formatChangeRate(rate: number | null | undefined): string {
  if (!isFiniteNumber(rate)) return DASH;

  const magnitude = percentFormatter.format(Math.abs(rate));
  const sign = rate < 0 && magnitude !== percentFormatter.format(0) ? '−' : '+';
  return `${sign}${magnitude}`;
}

export function formatPointChange(diff: number | null | undefined): string {
  const change = formatChangeRate(diff);
  return change === DASH ? DASH : `${change}p`;
}

export function formatChangeArrow(
  change: number | null | undefined,
  { invert = false, points = false }: { invert?: boolean; points?: boolean } = {},
): ChangeArrow | null {
  if (!isFiniteNumber(change)) return null;

  const percent = formatPercent(Math.abs(change));
  const magnitude = points ? `${percent}p` : percent;
  if (percent === zeroPercent) return { text: magnitude, tone: 'neutral', direction: null, magnitude };

  const increased = change > 0;
  const improved = invert ? !increased : increased;
  return {
    text: `${increased ? '▲' : '▼'} ${magnitude}`,
    tone: improved ? 'positive' : 'negative',
    direction: increased ? 'increase' : 'decrease',
    magnitude,
  };
}

export function formatShortDate(date: string | null | undefined): string {
  if (typeof date !== 'string' || !isValidDate(date)) return DASH;

  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  return `${month}/${day}`;
}

export function formatWeek(range: DateRange | null | undefined): string {
  const start = formatShortDate(range?.start);
  const end = formatShortDate(range?.end);
  return start === DASH || end === DASH ? DASH : `${start}~${end}`;
}
