import { del, get, set } from 'idb-keyval';
import type { Dataset, Settings } from '@/types';
import { COLUMNS, FILE_KINDS, type ColumnSpec } from './import/schema';
import { isSettlementAmountType } from './import/values';
import { isValidDate } from './metrics/period';
import { validateSettings } from './metrics/settings';

export const STORE_KEY = 'sellerdesk';

export type LoadResult =
  | { status: 'empty' }
  | { status: 'invalid' }
  | { status: 'ok'; dataset: Dataset; settings: Settings };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidColumnValue(value: unknown, { type, required }: ColumnSpec): boolean {
  if (value === null) return !required;

  switch (type) {
    case 'text':
      return typeof value === 'string';
    case 'int':
      return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
    case 'money':
      return typeof value === 'number' && Number.isFinite(value) && value >= 0;
    case 'signed_money':
      return typeof value === 'number' && Number.isFinite(value);
    case 'rate':
      return typeof value === 'number' && value >= 0 && value < 1;
    case 'date':
      return typeof value === 'string' && isValidDate(value);
    case 'amount_type':
      return isSettlementAmountType(value);
  }
}

function hasValidRows(rows: unknown, columns: readonly ColumnSpec[]): boolean {
  if (!Array.isArray(rows)) return false;

  for (const row of rows) {
    if (!isRecord(row) || !columns.every((column) => isValidColumnValue(row[column.name], column))) {
      return false;
    }
  }
  return true;
}

export async function load(): Promise<LoadResult> {
  let record: unknown;
  try {
    record = await get<unknown>(STORE_KEY);
  } catch {
    return { status: 'empty' };
  }
  if (record === undefined) return { status: 'empty' };

  try {
    if (!isRecord(record) || record.v !== 1) return { status: 'invalid' };

    const { dataset: storedDataset, settings: storedSettings } = record;
    if (!isRecord(storedDataset) || !isRecord(storedSettings)) return { status: 'invalid' };
    if (!FILE_KINDS.every((kind) => hasValidRows(storedDataset[kind], COLUMNS[kind]))) {
      return { status: 'invalid' };
    }

    const settings = {
      fx_krw_per_usd: storedSettings.fx_krw_per_usd,
      safety_days: storedSettings.safety_days,
      target_days: storedSettings.target_days,
    } as Settings;
    if (validateSettings(settings) !== null) return { status: 'invalid' };

    const dataset = Object.fromEntries(FILE_KINDS.map((kind) => [kind, storedDataset[kind]])) as Dataset;
    return { status: 'ok', dataset, settings };
  } catch {
    return { status: 'invalid' };
  }
}

export async function save(dataset: Dataset, settings: Settings): Promise<boolean> {
  try {
    await set(STORE_KEY, { v: 1, dataset, settings });
    return true;
  } catch {
    return false;
  }
}

export async function clear(): Promise<void> {
  try {
    await del(STORE_KEY);
  } catch {
    return;
  }
}
