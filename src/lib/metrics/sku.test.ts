import { describe, expect, it } from 'vitest';
import type { AmazonAd, AmazonSale, CoupangPO, Dataset, Kpis, Product } from '@/types';
import { computeChange, computeKpis, computeSkuRows, findMissingCostFields } from './sku';

const week = { start: '2026-11-23', end: '2026-11-29' };
const fx = 1_400;
const sku = 'SKU-01';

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

function product(code: string, overrides: Partial<Product> = {}): Product {
  return {
    sku: code,
    name: '코팅 시트',
    unit_cost_krw: 4_500,
    amazon_landing_cost_krw: 1_500,
    coupang_inbound_cost_krw: 800,
    lead_time_days: null,
    moq: null,
    amazon_referral_rate: 0.15,
    amazon_fba_fee_usd: 3.5,
    coupang_supply_price_krw: 12_000,
    ...overrides,
  };
}

function sale(code: string, units: number, salesUsd: number, date = week.start): AmazonSale {
  return { sku: code, date, units_ordered: units, ordered_product_sales_usd: salesUsd };
}

function ad(code: string, spendUsd: number, salesUsd: number, date = week.start): AmazonAd {
  return { sku: code, date, spend_usd: spendUsd, sales_usd: salesUsd };
}

function receipt(code: string, qty: number, receivedDate: string | null = week.start): CoupangPO {
  return {
    po_id: `${code}-${receivedDate ?? 'pending'}`,
    sku: code,
    confirmed_qty: qty + 10,
    received_qty: qty,
    expected_date: '2026-11-20',
    received_date: receivedDate,
  };
}

describe('computeSkuRows', () => {
  it('DATA_SPEC 예시의 판매와 광고를 주 양 끝까지 합산하고 정산을 제외한다', () => {
    const rows = computeSkuRows(dataset({
      products: [product(sku)],
      amazon_sales: [
        sale(sku, 40, 799.6),
        sale(sku, 60, 1_199.4, week.end),
        sale(sku, 50, 999.5, '2026-11-22'),
      ],
      amazon_ads: [ad(sku, 100, 250), ad(sku, 200, 350, week.end), ad(sku, 50, 70, '2026-11-30')],
      amazon_settlement: [
        { settlement_id: 'S-1', posted_date: week.start, sku, amount_type: 'referral_fee', amount_usd: -900 },
        { settlement_id: 'S-1', posted_date: week.end, sku, amount_type: 'refund', amount_usd: -200 },
      ],
    }), week, fx);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      sku,
      name: '코팅 시트',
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
      acos: 0.5,
      ad_status: 'loss',
    });
    expect(rows[0].margin).toBeCloseTo(868_810 / 2_798_600, 6);
    expect(rows[0].break_even_acos).toBeCloseTo(1_288_810 / 2_798_600, 6);
  });

  it('쿠팡은 주 안의 입고 수량만 합산하고 입고일이 없으면 제외한다', () => {
    const rows = computeSkuRows(dataset({
      products: [product(sku), product('입고 없음')],
      coupang_po: [
        receipt(sku, 20),
        receipt(sku, 30, week.end),
        receipt(sku, 300, '2026-11-22'),
        receipt('입고 없음', 500, '2026-11-30'),
        receipt('입고 없음', 400, null),
      ],
    }), week, fx);

    expect(rows[0]).toMatchObject({
      sku,
      amazon_revenue_krw: 0,
      coupang_revenue_krw: 600_000,
      revenue_krw: 600_000,
      profit_krw: 335_000,
      margin: 335_000 / 600_000,
    });
    expect(rows[1]).toMatchObject({ sku: '입고 없음', coupang_revenue_krw: 0, profit_krw: 0 });
  });

  it('채널별 운송비가 비어 있으면 0으로 계산하고 두 채널의 이익을 더한다', () => {
    const [row] = computeSkuRows(dataset({
      products: [product(sku, { amazon_landing_cost_krw: null, coupang_inbound_cost_krw: null })],
      amazon_sales: [sale(sku, 10, 200)],
      coupang_po: [receipt(sku, 10)],
    }), week, fx);

    expect(row).toMatchObject({ revenue_krw: 400_000, profit_krw: 219_000, margin: 219_000 / 400_000 });
  });

  it('순이익과 손익분기 ACoS의 달러 차감을 끝낸 뒤 원화로 환산한다', () => {
    const [row] = computeSkuRows(dataset({
      products: [product(sku, {
        unit_cost_krw: 0,
        amazon_landing_cost_krw: null,
        amazon_referral_rate: 0.5,
        amazon_fba_fee_usd: 0,
      })],
      amazon_sales: [sale(sku, 1, 1.03)],
      amazon_ads: [ad(sku, 0.01, 1)],
    }), week, 1_401);

    expect(row).toMatchObject({ amazon_revenue_krw: 1_443, profit_krw: 708, break_even_acos: 722 / 1_443 });
  });

  it.each([0, 0.0001])('판매액 $%s의 원화 매출이 0원이면 마진율과 손익분기 ACoS는 null이다', (salesUsd) => {
    const [row] = computeSkuRows(dataset({
      products: [product(sku)],
      amazon_sales: [sale(sku, 1, salesUsd)],
    }), week, fx);

    expect(row).toMatchObject({ revenue_krw: 0, margin: null, break_even_acos: null });
  });

  it.each([
    { label: '광고비 0', spendUsd: 0, adSalesUsd: 20, costKrw: null, acos: null, status: 'none' },
    { label: '광고 매출 0', spendUsd: 10, adSalesUsd: 0, costKrw: null, acos: null, status: 'loss' },
    { label: '손익분기 ACoS 0', spendUsd: 10, adSalesUsd: 20, costKrw: 112_600, acos: 0.5, status: 'loss' },
    { label: '손익분기 ACoS 음수', spendUsd: 10, adSalesUsd: 20, costKrw: 120_000, acos: 0.5, status: 'loss' },
    { label: '공장 단가 없음', spendUsd: 10, adSalesUsd: 20, costKrw: null, acos: 0.5, status: null },
    { label: 'ACoS와 손익분기 ACoS가 같음', spendUsd: 10, adSalesUsd: 20, costKrw: 42_600, acos: 0.5, status: 'ok' },
  ])('$label 광고 상태를 판정한다', ({ spendUsd, adSalesUsd, costKrw, acos, status }) => {
    const [row] = computeSkuRows(dataset({
      products: [product(sku, { unit_cost_krw: costKrw })],
      amazon_sales: [sale(sku, 1, 100)],
      amazon_ads: [ad(sku, spendUsd, adSalesUsd)],
    }), week, fx);

    expect(row).toMatchObject({ acos, ad_status: status });
    if (costKrw === null) expect(row.break_even_acos).toBeNull();
  });

  it('판매 없이 광고비만 지출하면 공장 단가와 수수료 정보가 비어도 광고비를 차감한다', () => {
    const [row] = computeSkuRows(dataset({
      products: [product(sku, {
        unit_cost_krw: null,
        amazon_referral_rate: null,
        amazon_fba_fee_usd: null,
      })],
      amazon_ads: [ad(sku, 300, 0)],
    }), week, fx);

    expect(row).toMatchObject({
      revenue_krw: 0, amazon_profit_krw: -420_000, coupang_profit_krw: 0, profit_krw: -420_000,
      margin: null, acos: null, break_even_acos: null, ad_status: 'loss',
    });
  });

  it('상품 마스터에 없는 SKU가 광고비만 지출해도 이익을 계산한다', () => {
    const [row] = computeSkuRows(dataset({ amazon_ads: [ad(sku, 5, 0)] }), week, fx);

    expect(row).toMatchObject({ name: null, profit_krw: -7_000 });
  });

  it('마스터와 주간 활동의 SKU를 모아 매출 내림차순, 동률이면 SKU 오름차순으로 정렬한다', () => {
    const rows = computeSkuRows(dataset({
      products: [product('C', { unit_cost_krw: null, amazon_referral_rate: null, amazon_fba_fee_usd: null }), product('B')],
      amazon_sales: [sale('B', 1, 20), sale('__proto__', 1, 30), sale('A', 1, 20)],
      amazon_ads: [ad('광고만', 5, 0), ad('기간 밖', 5, 0, '2026-11-30')],
      coupang_po: [receipt('입고만', 1)],
    }), week, fx);

    expect(rows.map((row) => row.sku)).toEqual(['__proto__', 'A', 'B', 'C', '광고만', '입고만']);
    expect(rows[0]).toMatchObject({ name: null, profit_krw: null });
    expect(rows[3]).toMatchObject({ profit_krw: 0, ad_status: 'none' });
    expect(rows[4]).toMatchObject({ name: null, profit_krw: -7_000, ad_status: 'loss' });
    expect(rows[5]).toMatchObject({ name: null, coupang_revenue_krw: null, profit_krw: null });
  });

  it.each([
    {
      label: '쿠팡 공급가가 비면 아마존 이익과 매출로 마진율을 계산한다',
      fields: { coupang_supply_price_krw: null },
      expected: {
        coupang_revenue_krw: null, revenue_krw: 28_000,
        amazon_profit_krw: 12_900, coupang_profit_krw: null, profit_krw: 12_900, margin: 12_900 / 28_000,
      },
    },
    {
      label: '공장 단가가 비면 양쪽 매출을 남기고 순이익과 마진율은 null이다',
      fields: { unit_cost_krw: null },
      expected: {
        coupang_revenue_krw: 24_000, revenue_krw: 52_000,
        amazon_profit_krw: null, coupang_profit_krw: null, profit_krw: null, margin: null,
      },
    },
    {
      label: '공장 단가와 쿠팡 공급가가 모두 비면 아마존 매출만 남긴다',
      fields: { unit_cost_krw: null, coupang_supply_price_krw: null },
      expected: {
        coupang_revenue_krw: null, revenue_krw: 28_000,
        amazon_profit_krw: null, coupang_profit_krw: null, profit_krw: null, margin: null,
      },
    },
    {
      label: 'FBA 수수료가 비면 쿠팡 이익과 매출로 마진율을 계산한다',
      fields: { amazon_fba_fee_usd: null },
      expected: {
        coupang_revenue_krw: 24_000, revenue_krw: 52_000,
        amazon_profit_krw: null, coupang_profit_krw: 13_400, profit_krw: 13_400, margin: 13_400 / 24_000,
      },
    },
  ])('$label', ({ fields, expected }) => {
    const [row] = computeSkuRows(dataset({
      products: [product(sku, fields)],
      amazon_sales: [sale(sku, 1, 20)],
      coupang_po: [receipt(sku, 2)],
    }), week, fx);

    expect(row).toMatchObject(expected);
  });

  it('쿠팡 입고 없이 아마존 수수료가 비면 순이익과 마진율은 null이다', () => {
    const [row] = computeSkuRows(dataset({
      products: [product(sku, { amazon_fba_fee_usd: null })],
      amazon_sales: [sale(sku, 1, 20)],
    }), week, fx);

    expect(row).toMatchObject({ amazon_profit_krw: null, coupang_profit_krw: 0, profit_krw: null, margin: null });
  });
});

describe('computeKpis', () => {
  function fixtureRows() {
    return computeSkuRows(dataset({
      products: [product(sku)],
      amazon_sales: [sale(sku, 1, 20), sale('SKU-02', 1, 10)],
      amazon_ads: [ad(sku, 1, 10), ad('SKU-02', 2, 0)],
      coupang_po: [receipt(sku, 2), receipt('SKU-02', 1)],
    }), week, fx);
  }

  it('채널별 매출·광고비를 합산하고 계산 가능한 이익만 더한다', () => {
    expect(computeKpis(fixtureRows())).toEqual({
      revenue_krw: 66_000,
      amazon_revenue_krw: 42_000,
      coupang_revenue_krw: 24_000,
      ad_spend_krw: 4_200,
      profit_krw: 24_900,
      amazon_profit_krw: null,
      margin: 24_900 / 52_000,
    });
  });

  it('전체 매출을 합산하고 마진율은 이익이 계산된 SKU의 매출로 나눈다', () => {
    const rows = computeSkuRows(dataset({
      products: [product('A', {
        unit_cost_krw: 700_000,
        amazon_landing_cost_krw: null,
        amazon_referral_rate: 0,
        amazon_fba_fee_usd: 0,
      })],
      amazon_sales: [sale('A', 1, 500), sale('B', 1, 500)],
    }), week, 2_000);

    expect(computeKpis(rows)).toMatchObject({ revenue_krw: 2_000_000, profit_krw: 300_000, margin: 0.3 });
  });

  it('한 채널의 이익만 있는 SKU가 섞일 때 이익을 계산한 채널 매출만 마진율에 반영한다', () => {
    const rows = computeSkuRows(dataset({
      products: [
        product(sku),
        product('MISSING-FEE', { amazon_fba_fee_usd: null }),
        product('MISSING-PRICE', { coupang_supply_price_krw: null }),
      ],
      amazon_sales: [sale(sku, 1, 20), sale('MISSING-FEE', 1, 20), sale('MISSING-PRICE', 1, 20)],
      amazon_ads: [ad('MISSING-PRICE', 1, 10)],
      coupang_po: [receipt(sku, 2), receipt('MISSING-FEE', 2), receipt('MISSING-PRICE', 2)],
    }), week, fx);

    expect(computeKpis(rows)).toEqual({
      revenue_krw: 132_000,
      amazon_revenue_krw: 84_000,
      coupang_revenue_krw: 48_000,
      ad_spend_krw: 1_400,
      profit_krw: 51_200,
      amazon_profit_krw: null,
      margin: 51_200 / 104_000,
    });
    expect(computeKpis(rows.filter((row) => row.sku === 'MISSING-FEE'))).toMatchObject({
      profit_krw: 13_400, amazon_profit_krw: null,
    });
    expect(computeKpis(rows.filter((row) => row.sku !== 'MISSING-FEE')).amazon_profit_krw).toBe(24_400);
  });

  it('이익이 계산된 SKU에 매출 없이 광고비만 있으면 합계 마진율은 null이다', () => {
    const rows = computeSkuRows(dataset({
      amazon_sales: [sale('판매만', 1, 10)],
      amazon_ads: [ad('광고만', 5, 0)],
    }), week, fx);

    expect(computeKpis(rows)).toMatchObject({ revenue_krw: 14_000, profit_krw: -7_000, margin: null });
  });

  it('행이 없거나 모두 이익을 계산할 수 없으면 이익과 마진율은 null이다', () => {
    expect(computeKpis([])).toEqual({
      revenue_krw: 0,
      amazon_revenue_krw: 0,
      coupang_revenue_krw: 0,
      ad_spend_krw: 0,
      profit_krw: null,
      amazon_profit_krw: null,
      margin: null,
    });
    expect(computeKpis(fixtureRows().slice(1))).toMatchObject({
      revenue_krw: 14_000, profit_krw: null, amazon_profit_krw: null, margin: null,
    });
  });

  it('이익 0은 합계에 반영하고 매출 0의 마진율은 null이다', () => {
    const inactive = computeSkuRows(dataset({ products: [product(sku)] }), week, fx);
    expect(computeKpis(inactive)).toMatchObject({ revenue_krw: 0, profit_krw: 0, amazon_profit_krw: 0, margin: null });
  });
});

describe('computeChange', () => {
  const previous: Kpis = {
    revenue_krw: 100,
    amazon_revenue_krw: 100,
    coupang_revenue_krw: 0,
    profit_krw: -100,
    amazon_profit_krw: -100,
    margin: -1,
    ad_spend_krw: 20,
  };

  it('전주 값의 절댓값을 기준으로 증감률을 계산하고 마진율은 차이를 구한다', () => {
    const current = { ...previous, revenue_krw: 200, profit_krw: -50, margin: -0.25, ad_spend_krw: 10 };

    expect(computeChange(current, previous)).toEqual({
      revenue_krw: 1,
      profit_krw: 0.5,
      margin_pp: 0.75,
      ad_spend_krw: -0.5,
    });
  });

  it('전주 기준값이 0이거나 어느 쪽 계산값이 null이면 해당 변화량은 null이다', () => {
    const zero = { ...previous, revenue_krw: 0, profit_krw: 0, margin: null, ad_spend_krw: 0 };

    expect(computeChange(previous, zero)).toEqual({
      revenue_krw: null,
      profit_krw: null,
      margin_pp: null,
      ad_spend_krw: null,
    });
    const missing = { ...previous, profit_krw: null, margin: null };
    expect(computeChange(missing, previous)).toMatchObject({ profit_krw: null, margin_pp: null });
    expect(computeChange(previous, missing)).toMatchObject({ profit_krw: null, margin_pp: null });
    expect(computeChange({ ...previous, margin: 0.25 }, { ...previous, margin: 0 }).margin_pp).toBe(0.25);
  });
});

it('findMissingCostFields는 마스터에서 주간 실적에 필요한 누락 필드만 순서대로 찾는다', () => {
  const missingCosts = {
    unit_cost_krw: null,
    amazon_referral_rate: null,
    amazon_fba_fee_usd: null,
    coupang_supply_price_krw: null,
  };
  const ds = dataset({
    products: [
      product('D', missingCosts),
      product('C', { amazon_fba_fee_usd: null }),
      product('B', missingCosts),
      product('A', missingCosts),
      product('E', missingCosts),
      product('F', { ...missingCosts, unit_cost_krw: 0, coupang_supply_price_krw: 0 }),
    ],
    amazon_sales: [sale('D', 10, 50, '2026-11-22'), sale('C', 0, 50), sale('A', 1, 0), sale('미등록', 1, 20)],
    amazon_ads: [ad('E', 10, 0)],
    coupang_po: [receipt('B', 1), receipt('A', 2, week.end), receipt('D', 1, null), receipt('F', 1)],
  });

  expect(findMissingCostFields(ds, week)).toEqual([
    { sku: 'A', fields: ['공장 단가', '수수료율·FBA 수수료'], unpriced_coupang_qty: 2 },
    { sku: 'B', fields: ['공장 단가'], unpriced_coupang_qty: 1 },
    { sku: 'C', fields: ['수수료율·FBA 수수료'], unpriced_coupang_qty: 0 },
  ]);
});
