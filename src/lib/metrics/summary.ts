import { formatChangeRate, formatDays, formatKrw, formatPercent, formatWeek } from '@/lib/format';
import type { WeeklyReport } from '@/types';

export function reportHeadline(report: Omit<WeeklyReport, 'headline'>): string {
  const { week, current, change, reorder, ad_loss: adLoss, overdue } = report;
  const performance = change !== null && change.revenue_krw !== null && change.profit_krw !== null
    ? `전주 대비 매출 ${formatChangeRate(change.revenue_krw)}, 순이익 ${formatChangeRate(change.profit_krw)}`
    : `${formatWeek(week)} 매출 ${formatKrw(current.revenue_krw)}, 순이익 ${formatKrw(current.profit_krw)}`;

  const decisionCounts = [
    ['발주', reorder.length],
    ['광고 축소', adLoss.length],
    ['쿠팡 미납', overdue.length],
  ] as const;
  const total = decisionCounts.reduce((sum, [, count]) => sum + count, 0);
  const decisionList = decisionCounts
    .filter(([, count]) => count > 0)
    .map(([label, count]) => `${label} ${count}`)
    .join(', ');
  const decisions = total > 0
    ? `결정할 일 ${total}건(${decisionList})`
    : '결정할 일이 없습니다';

  return `${performance}. ${decisions}.`;
}

export function summaryLines(report: WeeklyReport): string[] {
  const { week, current, previous, change, reorder, ad_loss: adLoss, overdue } = report;
  const performance = `${formatWeek(week)} 매출 ${formatKrw(current.revenue_krw)}, `
    + `순이익 ${formatKrw(current.profit_krw)}(마진율 ${formatPercent(current.margin)}).`;
  const comparison = previous === null
    ? '전주 데이터 없음.'
    : `전주 대비 매출 ${formatChangeRate(change?.revenue_krw)}, 순이익 ${formatChangeRate(change?.profit_krw)}.`;

  let reorderLine = '품절·품절 위험 SKU는 없습니다.';
  const [urgent] = reorder;
  if (urgent) {
    const urgency = urgent.status === 'stockout' ? '품절' : `소진 예상 ${formatDays(urgent.days_of_cover)}`;
    reorderLine = `품절·품절 위험 SKU는 ${reorder.length}개입니다. `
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
