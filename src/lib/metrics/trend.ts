import type { Dataset, DateRange, TrendPoint } from '@/types';
import { compareDates, previousWeek } from './period';
import { computeKpis, computeSkuRows } from './sku';

const MAX_TREND_WEEKS = 12;

export function computeTrend(ds: Dataset, lastWeek: DateRange, fx: number): TrendPoint[] {
  let firstDate: string | null = null;
  for (const rows of [ds.amazon_sales, ds.amazon_ads]) {
    for (const { date } of rows) {
      if (firstDate === null || compareDates(date, firstDate) < 0) firstDate = date;
    }
  }
  if (firstDate === null) return [];

  const trend: TrendPoint[] = [];
  let week = lastWeek;
  while (trend.length < MAX_TREND_WEEKS && compareDates(week.start, firstDate) >= 0) {
    const { revenue_krw, amazon_revenue_krw, coupang_revenue_krw, profit_krw } =
      computeKpis(computeSkuRows(ds, week, fx));
    trend.push({ week_start: week.start, revenue_krw, amazon_revenue_krw, coupang_revenue_krw, profit_krw });
    week = previousWeek(week);
  }
  return trend.reverse();
}
