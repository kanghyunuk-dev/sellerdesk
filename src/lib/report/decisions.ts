import { formatDays, formatInt, formatKrw, formatPercent } from '@/lib/format';
import { poRowId, skuRowId } from '@/lib/metrics/anchor';
import type { DecisionItem, WeeklyReport } from '@/types';

export function decisionItems(report: WeeklyReport): DecisionItem[] {
  const items: DecisionItem[] = [];

  for (const row of report.reorder) {
    const quantity = row.suggested_qty === null
      ? '발주 수량 계산 불가'
      : `${formatInt(row.suggested_qty)}개 발주`;
    const reason = row.status === 'stockout'
      ? '품절'
      : `소진 예상 ${formatDays(row.days_of_cover)} < 기준 ${formatDays(row.threshold_days)}`;
    items.push({
      kind: 'reorder',
      sku: row.sku,
      name: row.name,
      text: `${quantity} — ${reason}`,
      href: `/inventory#${skuRowId(row.sku)}`,
    });
  }

  for (const row of report.ad_loss) {
    const reason = row.acos === null
      ? '광고 매출 없이 광고비 지출'
      : `ACoS ${formatPercent(row.acos)} > 손익분기 ${formatPercent(row.break_even_acos)}`;
    items.push({
      kind: 'ad_cut',
      sku: row.sku,
      name: row.name,
      text: `광고 축소 검토 — ${reason}, 광고비 ${formatKrw(row.ad_spend_krw)}`,
      href: `/sku#${skuRowId(row.sku)}`,
    });
  }

  for (const row of report.overdue) {
    items.push({
      kind: 'overdue',
      sku: row.sku,
      name: row.name,
      text: `${row.po_id} 미입고 ${formatInt(row.shortfall_qty)}개, ${row.days_overdue}일 지연 — 쿠팡에 입고 일정 확인`,
      href: `/inventory#${poRowId(row.po_id)}`,
    });
  }

  return items;
}
