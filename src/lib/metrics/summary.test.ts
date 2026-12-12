import { describe, expect, it } from 'vitest';
import type { OverdueRow, ReorderRow, SkuRow, WeeklyReport } from '@/types';
import { headlineParts, reportHeadline, summaryLines } from './summary';

const report: WeeklyReport = {
  week: { start: '2026-11-23', end: '2026-11-29' },
  prev_week: { start: '2026-11-16', end: '2026-11-22' },
  headline: '결정할 일이 없습니다',
  current: {
    revenue_krw: 12_345_678,
    amazon_revenue_krw: 12_345_678,
    coupang_revenue_krw: 0,
    profit_krw: 3_456_789,
    margin: 0.28,
    ad_spend_krw: 420_000,
  },
  previous: null,
  change: null,
  reorder: [],
  ad_loss: [],
  overdue: [],
  sku_rows: [],
  prev_sku_rows: [],
};

const risk: ReorderRow = {
  sku: 'SKU-RISK',
  name: '코팅 시트',
  available: 240,
  inbound: 0,
  stock: 240,
  daily_demand: 10,
  days_of_cover: 24,
  lead_time_days: 40,
  threshold_days: 54,
  moq: null,
  suggested_qty: 760,
  status: 'risk',
};

const adLoss: SkuRow = {
  sku: 'SKU-AD',
  name: '펫 브러시',
  amazon_sales_usd: 1_999,
  amazon_revenue_krw: 2_798_600,
  coupang_revenue_krw: 0,
  revenue_krw: 2_798_600,
  ad_spend_usd: 300,
  ad_spend_krw: 420_000,
  ad_sales_usd: 600,
  amazon_profit_krw: 868_810,
  coupang_profit_krw: 0,
  profit_krw: 868_810,
  margin: 0.31,
  acos: 0.5,
  break_even_acos: 0.461,
  ad_status: 'loss',
};

const overdue: OverdueRow = {
  po_id: 'PO-1',
  sku: 'SKU-PO',
  name: '라벨 스티커',
  expected_date: '2026-11-25',
  confirmed_qty: 300,
  received_qty: 180,
  shortfall_qty: 120,
  days_overdue: 4,
};

describe('headlineParts', () => {
  it('매출·순이익 증감이 유한하면 증감 표시와 종류별 결정 건수를 반환한다', () => {
    expect(headlineParts({
      ...report,
      change: { revenue_krw: 0.123, profit_krw: -0.045, margin_pp: null, ad_spend_krw: null },
      reorder: [risk, { ...risk, sku: 'SKU-RISK-2' }],
      ad_loss: [adLoss],
      overdue: [overdue, { ...overdue, po_id: 'PO-2' }, { ...overdue, po_id: 'PO-3' }],
    })).toEqual({
      showChange: true,
      counts: { reorder: 2, ad_cut: 1, overdue: 3 },
      total: 6,
    });
  });

  it('증감과 결정할 일이 없으면 금액 표시와 0건을 반환한다', () => {
    expect(headlineParts(report)).toEqual({
      showChange: false,
      counts: { reorder: 0, ad_cut: 0, overdue: 0 },
      total: 0,
    });
  });

  it.each([
    { label: '순이익 증감이 null', revenue_krw: 0.123, profit_krw: null },
    { label: '매출 증감이 NaN', revenue_krw: NaN, profit_krw: -0.045 },
    { label: '매출 증감이 Infinity', revenue_krw: Infinity, profit_krw: -0.045 },
  ])('$label — 금액을 표시한다', ({ revenue_krw, profit_krw }) => {
    expect(headlineParts({
      ...report,
      change: { revenue_krw, profit_krw, margin_pp: null, ad_spend_krw: null },
    }).showChange).toBe(false);
  });
});

describe('reportHeadline', () => {
  it('전주 대비 매출·순이익과 종류별 결정 건수를 표시한다', () => {
    expect(reportHeadline({
      ...report,
      previous: { ...report.current, revenue_krw: 10_993_480, profit_krw: 3_619_674 },
      change: { revenue_krw: 0.123, profit_krw: -0.045, margin_pp: null, ad_spend_krw: null },
      reorder: [risk, { ...risk, sku: 'SKU-RISK-2' }],
      ad_loss: [adLoss],
      overdue: [overdue, { ...overdue, po_id: 'PO-2' }, { ...overdue, po_id: 'PO-3' }],
    })).toBe('전주 대비 매출 +12.3%, 순이익 −4.5%. 결정할 일 6건(발주 2, 광고 축소 1, 쿠팡 미납 3).');
  });

  it('전주 데이터와 결정할 일이 없으면 이번 주 날짜와 금액을 표시한다', () => {
    expect(reportHeadline(report)).toBe(
      '11/23~11/29 매출 12,345,678원, 순이익 3,456,789원. 결정할 일이 없습니다.',
    );
  });

  it('순이익을 계산할 수 없으면 이번 주 매출과 순이익의 대시를 표시한다', () => {
    expect(reportHeadline({
      ...report,
      current: { ...report.current, profit_krw: null, margin: null },
      previous: { ...report.current, revenue_krw: 10_993_480 },
      change: { revenue_krw: 0.123, profit_krw: null, margin_pp: null, ad_spend_krw: null },
      reorder: [risk],
    })).toBe('11/23~11/29 매출 12,345,678원, 순이익 —. 결정할 일 1건(발주 1).');
  });

  it('개수가 0인 종류는 목록에서 뺀다', () => {
    expect(reportHeadline({
      ...report,
      previous: { ...report.current, revenue_krw: 10_993_480, profit_krw: 3_619_674 },
      change: { revenue_krw: 0.123, profit_krw: -0.045, margin_pp: null, ad_spend_krw: null },
      reorder: [risk],
      overdue: [overdue, { ...overdue, po_id: 'PO-2' }, { ...overdue, po_id: 'PO-3' }],
    })).toBe('전주 대비 매출 +12.3%, 순이익 −4.5%. 결정할 일 4건(발주 1, 쿠팡 미납 3).');
  });

  it('매출 증감이 NaN이면 이번 주 날짜와 금액을 표시한다', () => {
    expect(reportHeadline({
      ...report,
      change: { revenue_krw: NaN, profit_krw: -0.045, margin_pp: null, ad_spend_krw: null },
    })).toBe('11/23~11/29 매출 12,345,678원, 순이익 3,456,789원. 결정할 일이 없습니다.');
  });
});

describe('summaryLines', () => {
  it('전주 데이터와 결정할 일이 없으면 각 빈 상태를 세 줄로 표시한다', () => {
    expect(summaryLines(report)).toEqual([
      '11/23~11/29 매출 12,345,678원, 순이익 3,456,789원(마진율 28.0%). 전주 데이터 없음.',
      '품절·품절 위험 SKU는 없습니다.',
      '광고 손실 SKU와 쿠팡 미납은 없습니다.',
    ]);
  });

  it('전주 대비의 부호와 품절인 첫 SKU를 표시한다', () => {
    const stockout: ReorderRow = {
      ...risk, sku: 'SKU-OUT', name: null, available: 0, stock: 0, days_of_cover: 0, status: 'stockout',
    };

    expect(summaryLines({
      ...report,
      previous: { ...report.current, revenue_krw: 10_993_480, profit_krw: 3_619_674 },
      change: { revenue_krw: 0.123, profit_krw: -0.045, margin_pp: null, ad_spend_krw: null },
      reorder: [stockout, risk],
      ad_loss: [adLoss],
      overdue: [overdue],
    })).toEqual([
      '11/23~11/29 매출 12,345,678원, 순이익 3,456,789원(마진율 28.0%). 전주 대비 매출 +12.3%, 순이익 −4.5%.',
      '품절·품절 위험 SKU는 2개입니다. 가장 급한 SKU는 SKU-OUT(품절)입니다.',
      '광고 손실 SKU는 1개, 쿠팡 미납은 1건입니다.',
    ]);
  });

  it('품절 위험인 첫 SKU의 상품명과 소진 예상일을 표시한다', () => {
    expect(summaryLines({ ...report, reorder: [risk] })[1]).toBe(
      '품절·품절 위험 SKU는 1개입니다. 가장 급한 SKU는 코팅 시트(소진 예상 24일)입니다.',
    );
  });

  it.each([
    { ad_loss: [adLoss], overdue: [], expected: '광고 손실 SKU는 1개이고, 쿠팡 미납은 없습니다.' },
    { ad_loss: [], overdue: [overdue], expected: '광고 손실 SKU는 없고, 쿠팡 미납은 1건입니다.' },
  ])('광고 손실과 쿠팡 미납 중 한쪽만 있으면 "$expected"를 표시한다', ({ expected, ...counts }) => {
    expect(summaryLines({ ...report, ...counts })[2]).toBe(expected);
  });

  it('광고 손실과 쿠팡 미납 건수에 천 단위 쉼표를 표시한다', () => {
    expect(summaryLines({
      ...report,
      ad_loss: Array<SkuRow>(1_234).fill(adLoss),
      overdue: Array<OverdueRow>(5_678).fill(overdue),
    })[2]).toBe('광고 손실 SKU는 1,234개, 쿠팡 미납은 5,678건입니다.');
  });
});
