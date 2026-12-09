import type { SettlementLine, SettlementSummaryRow } from '@/types';
import { compareDates } from './period';
import { compareText } from './reorder';

const AMOUNT_FIELDS = {
  sales: 'sales_usd',
  referral_fee: 'fees_usd',
  fba_fee: 'fees_usd',
  refund: 'refund_usd',
  other: 'other_usd',
} as const;

function roundUsd(amountUsd: number): number {
  const roundedUsd = Math.round(amountUsd * 100) / 100;
  return roundedUsd === 0 ? 0 : roundedUsd;
}

export function computeSettlementSummary(lines: readonly SettlementLine[]): SettlementSummaryRow[] {
  const bySettlement = new Map<string, SettlementSummaryRow>();

  for (const { settlement_id, posted_date, amount_type, amount_usd } of lines) {
    let row = bySettlement.get(settlement_id);
    if (row === undefined) {
      row = {
        settlement_id,
        start: posted_date,
        end: posted_date,
        sales_usd: 0,
        fees_usd: 0,
        refund_usd: 0,
        other_usd: 0,
        total_usd: 0,
      };
      bySettlement.set(settlement_id, row);
    }

    if (compareDates(posted_date, row.start) < 0) row.start = posted_date;
    if (compareDates(posted_date, row.end) > 0) row.end = posted_date;
    row[AMOUNT_FIELDS[amount_type]] += amount_usd;
  }

  const rows = [...bySettlement.values()];
  for (const row of rows) {
    row.sales_usd = roundUsd(row.sales_usd);
    row.fees_usd = roundUsd(row.fees_usd);
    row.refund_usd = roundUsd(row.refund_usd);
    row.other_usd = roundUsd(row.other_usd);
    row.total_usd = roundUsd(row.sales_usd + row.fees_usd + row.refund_usd + row.other_usd);
  }

  return rows.sort((a, b) => compareDates(b.end, a.end) || compareText(a.settlement_id, b.settlement_id));
}
