import {
  DASH, formatChangeArrow, formatDays, formatDecimal1, formatInt, formatKrw, formatPercent, formatUsd, formatWeek,
} from '@/lib/format';
import { addDays } from '@/lib/metrics/period';
import { compareText } from '@/lib/metrics/reorder';
import type { AiInput, TrendPoint, WeeklyReport } from '@/types';

const MAX_AI_ITEMS = 5;
const MAX_TREND_WEEKS = 6;

function changeRate(current: number, previous: number | null | undefined): number | null {
  if (previous === null || previous === undefined || previous === 0) return null;
  return (current - previous) / Math.abs(previous);
}

function percentChange(change: number | null | undefined, points = false): string {
  const formatted = formatChangeArrow(change, { points });
  if (formatted === null) return DASH;
  if (formatted.direction === null) return '변화 없음';

  const [increase, decrease] = points ? ['상승', '하락'] : ['증가', '감소'];
  return `${formatted.magnitude} ${formatted.direction === 'increase' ? increase : decrease}`;
}

function krwChange(changeKrw: number): string {
  const magnitude = formatKrw(Math.abs(changeKrw));
  if (magnitude === DASH) return DASH;
  if (magnitude === '0원') return '변화 없음';
  return `${magnitude} ${changeKrw > 0 ? '증가' : '감소'}`;
}

function moneyKpi(
  label: AiInput['kpis'][number]['label'],
  currentKrw: number | null,
  previousKrw: number | null | undefined,
  change: number | null | undefined,
): AiInput['kpis'][number] {
  return { label, current: formatKrw(currentKrw), previous: formatKrw(previousKrw), change: percentChange(change) };
}

function kpiRows(report: WeeklyReport): AiInput['kpis'] {
  const { current, previous } = report;
  const change = previous === null ? null : report.change;
  return [
    moneyKpi('매출', current.revenue_krw, previous?.revenue_krw, change?.revenue_krw),
    moneyKpi('아마존 매출', current.amazon_revenue_krw, previous?.amazon_revenue_krw,
      changeRate(current.amazon_revenue_krw, previous?.amazon_revenue_krw)),
    moneyKpi('쿠팡 매출', current.coupang_revenue_krw, previous?.coupang_revenue_krw,
      changeRate(current.coupang_revenue_krw, previous?.coupang_revenue_krw)),
    moneyKpi('순이익', current.profit_krw, previous?.profit_krw, change?.profit_krw),
    {
      label: '마진율',
      current: formatPercent(current.margin),
      previous: formatPercent(previous?.margin),
      change: percentChange(change?.margin_pp, true),
    },
    moneyKpi('광고비', current.ad_spend_krw, previous?.ad_spend_krw, change?.ad_spend_krw),
  ];
}

function moversOf(report: WeeklyReport): AiInput['movers'] {
  if (report.previous === null) return [];

  const currentBySku = new Map(report.sku_rows.map((row) => [row.sku, row]));
  const previousBySku = new Map(report.prev_sku_rows.map((row) => [row.sku, row]));
  const skus = new Set([...currentBySku.keys(), ...previousBySku.keys()]);
  const movers = [];
  for (const sku of skus) {
    const current = currentBySku.get(sku);
    const previous = previousBySku.get(sku);
    const profitKrw = current === undefined ? 0 : current.profit_krw;
    const previousProfitKrw = previous === undefined ? 0 : previous.profit_krw;
    if (profitKrw === null || previousProfitKrw === null || profitKrw === previousProfitKrw) continue;

    movers.push({ sku, current, previous, profitKrw, previousProfitKrw, profitChangeKrw: profitKrw - previousProfitKrw });
  }

  return movers
    .sort((a, b) => Math.abs(b.profitChangeKrw) - Math.abs(a.profitChangeKrw) || compareText(a.sku, b.sku))
    .slice(0, MAX_AI_ITEMS)
    .map(({ sku, current, previous, profitKrw, previousProfitKrw, profitChangeKrw }) => {
      const revenueKrw = current?.revenue_krw ?? 0;
      const previousRevenueKrw = previous?.revenue_krw ?? 0;

      return {
        sku,
        profit_change: krwChange(profitChangeKrw),
        revenue: formatKrw(revenueKrw),
        prev_revenue: formatKrw(previousRevenueKrw),
        revenue_change: percentChange(changeRate(revenueKrw, previousRevenueKrw)),
        profit: formatKrw(profitKrw),
        prev_profit: formatKrw(previousProfitKrw),
        margin: formatPercent(current?.margin),
        prev_margin: formatPercent(previous?.margin),
        amazon_revenue: formatKrw(current?.amazon_revenue_krw ?? 0),
        coupang_revenue: formatKrw(current === undefined ? 0 : current.coupang_revenue_krw),
        ad_spend: formatUsd(current?.ad_spend_usd ?? 0),
        prev_ad_spend: formatUsd(previous?.ad_spend_usd ?? 0),
        acos: formatPercent(current?.acos),
        break_even_acos: formatPercent(current?.break_even_acos),
      };
    });
}

export function toAiInput(report: WeeklyReport, trend: TrendPoint[]): AiInput {
  return {
    week: formatWeek(report.week),
    prev_week: formatWeek(report.prev_week),
    kpis: kpiRows(report),
    trend: trend.slice(-MAX_TREND_WEEKS).map((point) => ({
      week: formatWeek({ start: point.week_start, end: addDays(point.week_start, 6) }),
      revenue: formatKrw(point.revenue_krw),
      profit: formatKrw(point.profit_krw),
    })),
    movers: moversOf(report),
    reorder: report.reorder.slice(0, MAX_AI_ITEMS).map((row) => ({
      sku: row.sku,
      status: row.status === 'stockout' ? '품절' : '품절 위험',
      available: formatInt(row.available),
      inbound: formatInt(row.inbound),
      daily_demand: formatDecimal1(row.daily_demand),
      days_of_cover: formatDays(row.days_of_cover),
      lead_time: formatDays(row.lead_time_days),
      threshold: formatDays(row.threshold_days),
      suggested_qty: formatInt(row.suggested_qty),
      moq: formatInt(row.moq),
    })),
    ad_loss: report.ad_loss.slice(0, MAX_AI_ITEMS).map((row) => ({
      sku: row.sku,
      acos: formatPercent(row.acos),
      break_even_acos: formatPercent(row.break_even_acos),
      ad_spend: formatUsd(row.ad_spend_usd),
      ad_sales: formatUsd(row.ad_sales_usd),
      revenue: formatKrw(row.revenue_krw),
      profit: formatKrw(row.profit_krw),
      margin: formatPercent(row.margin),
    })),
    overdue: report.overdue.slice(0, MAX_AI_ITEMS).map((row) => ({
      sku: row.sku,
      expected_date: row.expected_date,
      confirmed_qty: formatInt(row.confirmed_qty),
      received_qty: formatInt(row.received_qty),
      shortfall_qty: formatInt(row.shortfall_qty),
      days_overdue: formatDays(row.days_overdue),
    })),
  };
}

export function cleanComment(text: string): string {
  return text
    .split(/\r\n|[\r\n\u0085\u2028\u2029\v\f]/)
    .map((line) => line.trim()
      .replace(/^#+\s*/, '')
      .replace(/^[*•] /, '- ')
      .replace(/\*\*|__|`/g, '')
      .trim())
    .filter((line) => line !== '')
    .join('\n');
}
