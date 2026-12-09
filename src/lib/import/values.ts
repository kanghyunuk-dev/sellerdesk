import { isValidDate } from '@/lib/metrics/period';
import type { SettlementAmountType } from '@/types';
import type { ValueType } from './schema';

export type CellValue = string | number | null;
export type CellResult = { ok: true; value: CellValue } | { ok: false };

const DECIMAL = /^-?(?:\d+(?:\.\d*)?|\.\d+)$/;
const GROUPED_DECIMAL = /^-?\d{1,3}(?:,\d{3})+(?:\.\d*)?$/;
const AMOUNT_TYPES: ReadonlySet<string> = new Set<SettlementAmountType>([
  'sales', 'referral_fee', 'fba_fee', 'refund', 'other',
]);

export function isSettlementAmountType(value: unknown): value is SettlementAmountType {
  return typeof value === 'string' && AMOUNT_TYPES.has(value);
}

function removeGrouping(text: string): string | null {
  if (!text.includes(',')) return text;
  return GROUPED_DECIMAL.test(text) ? text.replace(/,/g, '') : null;
}

function parseFiniteNumber(text: string): CellResult {
  const value = Number(text);
  if (!Number.isFinite(value)) return { ok: false };
  return { ok: true, value: value === 0 ? 0 : value };
}

function parseMoney(text: string, signed: boolean): CellResult {
  const amount = removeGrouping(text.replace(/[$₩원\s]/g, ''));
  if (amount === null || !DECIMAL.test(amount) || (!signed && amount.startsWith('-'))) return { ok: false };
  return parseFiniteNumber(amount);
}

function parseRate(text: string): CellResult {
  const percent = text.endsWith('%');
  const numberText = percent ? text.slice(0, -1).trimEnd() : text;
  if (!DECIMAL.test(numberText) || numberText.startsWith('-')) return { ok: false };

  const value = Number(numberText) / (percent ? 100 : 1);
  return value < 1 ? { ok: true, value } : { ok: false };
}

function parseDate(text: string): CellResult {
  const match = /^(\d{4})([-/])(\d{1,2})\2(\d{1,2})$/.exec(text);
  if (!match) return { ok: false };

  const [, year, , month, day] = match;
  const value = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  return isValidDate(value) ? { ok: true, value } : { ok: false };
}

export function parseCell(type: ValueType, raw: string): CellResult {
  const text = raw.trim();
  if (text === '') return { ok: true, value: null };

  switch (type) {
    case 'text':
      return { ok: true, value: text };
    case 'int': {
      const digits = removeGrouping(text);
      if (digits === null || !/^\d+$/.test(digits)) return { ok: false };

      const value = Number(digits);
      return Number.isSafeInteger(value) ? { ok: true, value } : { ok: false };
    }
    case 'money':
    case 'signed_money':
      return parseMoney(text, type === 'signed_money');
    case 'rate':
      return parseRate(text);
    case 'date':
      return parseDate(text);
    case 'amount_type': {
      const value = text.toLowerCase();
      return isSettlementAmountType(value) ? { ok: true, value } : { ok: false };
    }
  }
}
