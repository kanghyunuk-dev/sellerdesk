import { formatChangeRate, formatDays, formatKrw, formatPercent, formatWeek } from '@/lib/format';
import type { WeeklyReport } from '@/types';

export function reportHeadline(reorderCount: number, adLossCount: number, overdueCount: number): string {
  const total = reorderCount + adLossCount + overdueCount;
  return total > 0
    ? `결정할 일 ${total}건 — 발주 ${reorderCount} · 광고 축소 ${adLossCount} · 쿠팡 미납 ${overdueCount}`
    : '이번 주 결정할 일은 없습니다';
}

export function summaryLines(report: WeeklyReport): string[] {
  const { week, current, previous, change, reorder, ad_loss: adLoss, overdue } = report;
  const performance = `지난주(${formatWeek(week)}) 매출 ${formatKrw(current.revenue_krw)}, `
    + `순이익 ${formatKrw(current.profit_krw)}(마진율 ${formatPercent(current.margin)}).`;
  const comparison = previous === null
    ? '전주 데이터 없음.'
    : `전주 대비 매출 ${formatChangeRate(change?.revenue_krw)}, 순이익 ${formatChangeRate(change?.profit_krw)}.`;

  let reorderLine = '발주가 필요한 SKU는 없습니다.';
  const [urgent] = reorder;
  if (urgent) {
    const urgency = urgent.status === 'stockout' ? '품절' : `소진 예상 ${formatDays(urgent.days_of_cover)}`;
    reorderLine = `발주가 필요한 SKU는 ${reorder.length}개입니다. `
      + `가장 급한 SKU는 ${urgent.name ?? urgent.sku}(${urgency})입니다.`;
  }

  const adLossCount = adLoss.length;
  const overdueCount = overdue.length;
  const adAndOverdueLine = adLossCount === 0 && overdueCount === 0
    ? '광고 손실 SKU와 쿠팡 미납은 없습니다.'
    : `광고 손실 SKU ${adLossCount > 0 ? `${adLossCount}개` : '없음'}, `
      + `쿠팡 미납 ${overdueCount > 0 ? `${overdueCount}건` : '없음'}입니다.`;

  return [`${performance} ${comparison}`, reorderLine, adAndOverdueLine];
}
