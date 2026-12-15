import { formatChangeRate, formatDays, formatInt, formatKrw, formatPercent, formatWeek } from '@/lib/format';
import type { KpiChange, Kpis, WeeklyReport } from '@/types';
import { reliesOnInbound, stockoutGapDays } from './reorder';
import { changeRate } from './sku';

export interface HeadlineParts {
  showChange: boolean;
  amazonChange: { revenue_krw: number; profit_krw: number } | null;
  counts: { reorder: number; ad_cut: number; overdue: number };
  total: number;
}

function hasCoupangRevenue(current: Kpis, previous: Kpis): boolean {
  return current.coupang_revenue_krw > 0 || previous.coupang_revenue_krw > 0;
}

export function headlineParts(report: Omit<WeeklyReport, 'headline'>): HeadlineParts {
  const { current, previous, change, reorder, ad_loss: adLoss, overdue } = report;
  const counts = { reorder: reorder.length, ad_cut: adLoss.length, overdue: overdue.length };
  const showChange = Number.isFinite(change?.revenue_krw) && Number.isFinite(change?.profit_krw);
  let amazonChange: HeadlineParts['amazonChange'] = null;
  if (showChange && previous && hasCoupangRevenue(current, previous)) {
    const revenue = changeRate(current.amazon_revenue_krw, previous.amazon_revenue_krw);
    const profit = changeRate(current.amazon_profit_krw, previous.amazon_profit_krw);
    if (revenue !== null && profit !== null && Number.isFinite(revenue) && Number.isFinite(profit)) {
      amazonChange = { revenue_krw: revenue, profit_krw: profit };
    }
  }

  return {
    showChange,
    amazonChange,
    counts,
    total: counts.reorder + counts.ad_cut + counts.overdue,
  };
}

function formatPerformanceChange(change: KpiChange | null, amazonChange: HeadlineParts['amazonChange']): string {
  const amazonRevenue = amazonChange ? `(아마존 ${formatChangeRate(amazonChange.revenue_krw)})` : '';
  const amazonProfit = amazonChange ? `(아마존 ${formatChangeRate(amazonChange.profit_krw)})` : '';
  return `전주 대비 매출 ${formatChangeRate(change?.revenue_krw)}${amazonRevenue}, `
    + `순이익 ${formatChangeRate(change?.profit_krw)}${amazonProfit}`;
}

export function reportHeadline(report: Omit<WeeklyReport, 'headline'>): string {
  const { week, current, change } = report;
  const { showChange, amazonChange, counts, total } = headlineParts(report);
  const performance = showChange
    ? formatPerformanceChange(change, amazonChange)
    : `${formatWeek(week)} 매출 ${formatKrw(current.revenue_krw)}, 순이익 ${formatKrw(current.profit_krw)}`;

  const decisionCounts = [
    ['발주', counts.reorder],
    ['광고 축소', counts.ad_cut],
    ['쿠팡 미납', counts.overdue],
  ] as const;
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
  const { amazonChange } = headlineParts(report);
  const performance = `${formatWeek(week)} 매출 ${formatKrw(current.revenue_krw)}, `
    + `순이익 ${formatKrw(current.profit_krw)}(마진율 ${formatPercent(current.margin)}).`;
  const comparison = previous === null
    ? '전주 데이터 없음.'
    : `${formatPerformanceChange(change, amazonChange)}.`;
  let performanceLine = `${performance} ${comparison}`;
  if (previous && hasCoupangRevenue(current, previous)) {
    performanceLine += ` 쿠팡 매출은 입고된 주에 잡히며 ${formatKrw(current.coupang_revenue_krw)}`
      + `(전주 ${formatKrw(previous.coupang_revenue_krw)})입니다.`;
  }

  let reorderLine = '품절·품절 위험 SKU는 없습니다.';
  const [urgent] = reorder;
  if (urgent) {
    const urgency = urgent.status === 'stockout' ? '품절' : `소진 예상 ${formatDays(urgent.days_of_cover)}`;
    reorderLine = `품절·품절 위험 SKU는 ${reorder.length}개입니다. `
      + `가장 급한 SKU는 ${urgent.name ?? urgent.sku}(${urgency})입니다.`;
    const gapDays = stockoutGapDays(urgent);
    if (gapDays !== null && gapDays > 0) {
      const inboundPremise = reliesOnInbound(urgent) ? '입고 예정 재고가 제때 들어오고 ' : '';
      reorderLine += ` 리드타임이 ${formatDays(urgent.lead_time_days)}이라 ${inboundPremise}바로 발주해도 약 ${formatInt(gapDays)}일간 품절이 예상됩니다.`;
    } else if (gapDays === 0 && urgent.status === 'risk') {
      reorderLine += reliesOnInbound(urgent)
        ? ' 입고 예정 재고가 제때 들어오면, 바로 발주해 그 재고가 떨어지기 전에 입고할 수 있습니다.'
        : ' 바로 발주하면 품절 전에 입고할 수 있습니다.';
    }
  }

  const adLossCount = adLoss.length;
  const overdueCount = overdue.length;
  let adAndOverdueLine = '광고 손실 SKU와 쿠팡 미납은 없습니다.';
  if (adLossCount > 0 && overdueCount > 0) {
    adAndOverdueLine = `광고 손실 SKU는 ${formatInt(adLossCount)}개, 쿠팡 미납은 ${formatInt(overdueCount)}건입니다.`;
  } else if (adLossCount > 0) {
    adAndOverdueLine = `광고 손실 SKU는 ${formatInt(adLossCount)}개이고, 쿠팡 미납은 없습니다.`;
  } else if (overdueCount > 0) {
    adAndOverdueLine = `광고 손실 SKU는 없고, 쿠팡 미납은 ${formatInt(overdueCount)}건입니다.`;
  }

  return [performanceLine, reorderLine, adAndOverdueLine];
}
