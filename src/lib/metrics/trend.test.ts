import { describe, expect, it } from 'vitest';
import { generateSample } from '@/lib/sample/generate';
import type { AmazonSale, Dataset } from '@/types';
import { computeDashboard } from './dashboard';
import { addDays } from './period';
import { DEFAULT_SETTINGS } from './settings';
import { computeTrend } from './trend';

const lastWeek = { start: '2026-11-23', end: '2026-11-29' };
const { fx_krw_per_usd: fx } = DEFAULT_SETTINGS;

function dataset(overrides: Partial<Dataset> = {}): Dataset {
  return {
    products: [],
    amazon_sales: [],
    amazon_ads: [],
    amazon_settlement: [],
    inventory: [],
    coupang_po: [],
    ...overrides,
  };
}

function sale(date: string, units = 1): AmazonSale {
  return { date, sku: 'SKU-01', units_ordered: units, ordered_product_sales_usd: units * 10 };
}

describe('computeTrend', () => {
  it('샘플에서 첫 불완전 주를 제외하고 완성된 12주를 오래된 순서로 계산한다', () => {
    const trend = computeTrend(generateSample(), lastWeek, fx);

    expect(trend.map(({ week_start }) => week_start)).toEqual([
      '2026-09-07', '2026-09-14', '2026-09-21', '2026-09-28',
      '2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26',
      '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23',
    ]);
  });

  it('샘플의 마지막 주 매출과 순이익은 주간 리포트의 이번 주 KPI와 같다', () => {
    const sample = generateSample();
    const { report } = computeDashboard(sample, DEFAULT_SETTINGS);
    const { revenue_krw, amazon_revenue_krw, coupang_revenue_krw, profit_krw } = report!.current;

    expect(computeTrend(sample, lastWeek, fx).at(-1)).toEqual({
      week_start: lastWeek.start,
      revenue_krw,
      amazon_revenue_krw,
      coupang_revenue_krw,
      profit_krw,
    });
  });

  it('샘플에서 쿠팡 입고 주와 입고가 없는 주의 채널별 매출을 계산한다', () => {
    const trend = computeTrend(generateSample(), lastWeek, fx);

    expect(trend.slice(-2)).toMatchObject([
      { week_start: '2026-11-16', amazon_revenue_krw: 20_134_646, coupang_revenue_krw: 0 },
      { week_start: '2026-11-23', amazon_revenue_krw: 20_116_530, coupang_revenue_krw: 4_708_800 },
    ]);
  });

  it('샘플의 모든 주에서 채널별 매출의 합이 전체 매출과 같다', () => {
    const trend = computeTrend(generateSample(), lastWeek, fx);

    for (const { amazon_revenue_krw, coupang_revenue_krw, revenue_krw } of trend) {
      expect(amazon_revenue_krw + coupang_revenue_krw).toBe(revenue_krw);
    }
  });

  it('완성된 13주 중 최근 12주만 포함한다', () => {
    const ds = dataset({
      amazon_sales: Array.from({ length: 13 }, (_, index) => sale(addDays(lastWeek.start, -7 * index))),
    });

    const trend = computeTrend(ds, lastWeek, fx);

    expect(trend).toHaveLength(12);
    expect(trend[0].week_start).toBe('2026-09-07');
    expect(trend.at(-1)?.week_start).toBe(lastWeek.start);
  });

  it('데이터의 첫날이 월요일이고 3주만 있으면 그 3주를 모두 포함한다', () => {
    const ds = dataset({
      amazon_sales: [sale(lastWeek.end), sale('2026-11-09'), sale('2026-11-16')],
    });

    expect(computeTrend(ds, lastWeek, fx).map(({ week_start }) => week_start))
      .toEqual(['2026-11-09', '2026-11-16', lastWeek.start]);
  });

  it('판매보다 이른 광고일이 수요일이면 그 주를 빼고 다음 주부터 포함한다', () => {
    const ds = dataset({
      amazon_sales: [sale(lastWeek.end)],
      amazon_ads: [
        { date: '2026-11-18', sku: 'SKU-01', spend_usd: 0, sales_usd: 0 },
        { date: '2026-11-11', sku: 'SKU-01', spend_usd: 0, sales_usd: 0 },
      ],
    });

    expect(computeTrend(ds, lastWeek, fx).map(({ week_start }) => week_start))
      .toEqual(['2026-11-16', lastWeek.start]);
  });

  it('마지막 주의 월요일이 첫 판매일보다 앞서면 빈 배열을 반환한다', () => {
    const ds = dataset({ amazon_sales: [sale(lastWeek.end)] });

    expect(computeTrend(ds, lastWeek, fx)).toEqual([]);
  });

  it('중간에 집계할 행이 없는 주를 매출 0과 순이익 null로 유지한다', () => {
    const ds = dataset({ amazon_sales: [sale('2026-11-09'), sale(lastWeek.end, 2)] });

    expect(computeTrend(ds, lastWeek, fx)).toEqual([
      { week_start: '2026-11-09', revenue_krw: 14_000, amazon_revenue_krw: 14_000, coupang_revenue_krw: 0, profit_krw: null },
      { week_start: '2026-11-16', revenue_krw: 0, amazon_revenue_krw: 0, coupang_revenue_krw: 0, profit_krw: null },
      { week_start: lastWeek.start, revenue_krw: 28_000, amazon_revenue_krw: 28_000, coupang_revenue_krw: 0, profit_krw: null },
    ]);
  });

  it('상품 마스터가 없어도 주별 매출을 계산하고 순이익은 null로 둔다', () => {
    const ds = dataset({ amazon_sales: [sale('2026-11-16', 2), sale(lastWeek.start, 3)] });

    expect(computeTrend(ds, lastWeek, fx)).toEqual([
      { week_start: '2026-11-16', revenue_krw: 28_000, amazon_revenue_krw: 28_000, coupang_revenue_krw: 0, profit_krw: null },
      { week_start: lastWeek.start, revenue_krw: 42_000, amazon_revenue_krw: 42_000, coupang_revenue_krw: 0, profit_krw: null },
    ]);
  });

  it('쿠팡 매출이 없는 주에 환율이 두 배면 원화 매출도 두 배다', () => {
    const ds = dataset({ amazon_sales: [sale(lastWeek.start, 2)] });

    expect(computeTrend(ds, lastWeek, fx)[0].revenue_krw).toBe(28_000);
    expect(computeTrend(ds, lastWeek, 2_800)[0].revenue_krw).toBe(56_000);
  });
});
