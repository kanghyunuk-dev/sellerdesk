import { del, get, set } from 'idb-keyval';
import type { Dataset, Settings } from '@/types';
import { FILE_KINDS } from './import/schema';
import { validateSettings } from './metrics/settings';

export const STORE_KEY = 'sellerdesk';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function load(): Promise<{ dataset: Dataset; settings: Settings } | null> {
  try {
    const record = await get<unknown>(STORE_KEY);
    if (!isRecord(record) || record.v !== 1) return null;

    const { dataset: storedDataset, settings: storedSettings } = record;
    if (!isRecord(storedDataset) || !FILE_KINDS.every((kind) => Array.isArray(storedDataset[kind]))) return null;
    if (!isRecord(storedSettings)) return null;

    const settings = {
      fx_krw_per_usd: storedSettings.fx_krw_per_usd,
      safety_days: storedSettings.safety_days,
      target_days: storedSettings.target_days,
    } as Settings;
    if (validateSettings(settings) !== null) return null;

    // 행의 모양은 CSV를 가져올 때 검증한다.
    const dataset = Object.fromEntries(FILE_KINDS.map((kind) => [kind, storedDataset[kind]])) as Dataset;
    return { dataset, settings };
  } catch {
    return null;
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
