import type { AnyRecord, Coverage, FileKind, RecordByKind } from '@/types';
import { compareDates } from './period';

const DATE_FIELDS = {
  amazon_sales: 'date',
  amazon_ads: 'date',
  amazon_settlement: 'posted_date',
  inventory: 'snapshot_date',
  coupang_po: 'expected_date',
} as const satisfies { [K in Exclude<FileKind, 'products'>]: keyof RecordByKind[K] };

export function coverageOf(kind: FileKind, rows: readonly AnyRecord[]): Coverage[FileKind] {
  if (kind === 'products') return { rows: rows.length, start: null, end: null };

  const dateField = DATE_FIELDS[kind];
  let start: string | null = null;
  let end: string | null = null;
  for (const row of rows) {
    const date = (row as Partial<Record<typeof dateField, string>>)[dateField];
    if (date === undefined) continue;
    if (start === null || compareDates(date, start) < 0) start = date;
    if (end === null || compareDates(date, end) > 0) end = date;
  }
  return { rows: rows.length, start, end };
}
