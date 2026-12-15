import { describe, expect, it } from 'vitest';
import type { AmazonSale, CoupangPO, Dataset, InventorySnapshot, Product, Settings } from '@/types';
import { computeOverdue, computeReorder, findSkusMissingFromInventory, reliesOnInbound, stockoutGapDays } from './reorder';

const baseDate = '2026-11-29';
const sku = 'SKU-01';
const settings: Settings = { fx_krw_per_usd: 1_400, safety_days: 14, target_days: 60 };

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
    unit_cost_krw: null,
    amazon_landing_cost_krw: null,
    coupang_inbound_cost_krw: null,
    lead_time_days: 45,
    moq: null,
    amazon_referral_rate: null,
    amazon_fba_fee_usd: null,
    coupang_supply_price_krw: null,
    ...overrides,
  };
}

function snapshot(code: string, available: number, inbound = 0, date = baseDate): InventorySnapshot {
  return { sku: code, snapshot_date: date, available, inbound };
}

function sale(code: string, units: number, date = baseDate): AmazonSale {
  return { sku: code, date, units_ordered: units, ordered_product_sales_usd: units * 20 };
}

function order(id: string, overrides: Partial<CoupangPO> = {}): CoupangPO {
  return {
    po_id: id,
    sku,
    expected_date: '2026-11-25',
    confirmed_qty: 300,
    received_qty: 180,
    received_date: '2026-11-26',
    ...overrides,
  };
}

describe('computeReorder', () => {
  it.each([
    { moq: 500, suggestedQty: 550 },
    { moq: 1_000, suggestedQty: 1_000 },
    { moq: null, suggestedQty: 550 },
    { moq: 0, suggestedQty: 550 },
  ])('DATA_SPEC 예시에서 MOQ $moq에 추천 수량 $suggestedQty개를 계산한다', ({ moq, suggestedQty }) => {
    const ds = dataset({
      products: [product(sku, { moq })],
      inventory: [snapshot(sku, 300, 200)],
      amazon_sales: [sale(sku, 280)],
    });

    expect(computeReorder(ds, baseDate, settings)).toEqual([{
      sku,
      name: '코팅 시트',
      available: 300,
      inbound: 200,
      stock: 500,
      daily_demand: 10,
      days_of_cover: 50,
      lead_time_days: 45,
      threshold_days: 59,
      moq,
      suggested_qty: suggestedQty,
      status: 'risk',
    }]);
  });

  it('기준일을 포함한 28일의 아마존 판매와 쿠팡 입고를 합산한다', () => {
    const ds = dataset({
      inventory: [snapshot(sku, 30)],
      amazon_sales: [sale(sku, 280, '2026-11-01'), sale(sku, 28, '2026-11-02'), sale(sku, 56), sale(sku, 280, '2026-11-30')],
      coupang_po: [
        order('PO-1', { received_qty: 28, received_date: '2026-11-02' }),
        order('PO-2', { received_qty: 56, received_date: baseDate }),
        order('PO-3', { received_qty: 280, received_date: '2026-11-01' }),
        order('PO-4', { received_qty: 280, received_date: '2026-11-30' }),
        order('PO-5', { received_qty: 280, received_date: null }),
      ],
    });

    expect(computeReorder(ds, baseDate, settings)[0]).toMatchObject({ daily_demand: 6, days_of_cover: 5 });
  });

  it.each([
    [28, 'ok'],
    [29, 'risk'],
  ] as const)('재고와 28일 수요가 9개씩이면 소진 예상일 28일과 기준 일수 %i일을 비교해 %s로 판정한다', (thresholdDays, status) => {
    const ds = dataset({
      products: [product(sku, { lead_time_days: thresholdDays - settings.safety_days })],
      inventory: [snapshot(sku, 9)],
      amazon_sales: [sale(sku, 9)],
    });

    const [row] = computeReorder(ds, baseDate, settings);

    expect(row).toMatchObject({ threshold_days: thresholdDays, status });
    expect(row.days_of_cover).toBe(28);
  });

  it('재고 파일의 가장 늦은 스냅샷에 있는 SKU의 가용·입고 예정 수량을 합산한다', () => {
    const ds = dataset({
      products: [product(sku), product('재고 없음')],
      amazon_sales: [sale('__proto__', 28), sale('재고 없음', 28)],
      inventory: [
        snapshot(sku, 200, 20, '2026-11-30'),
        snapshot(sku, 900, 900, '2026-11-28'),
        snapshot('이전 재고', 900),
        snapshot('__proto__', 30, 5, '2026-11-30'),
        snapshot(sku, 100, 30, '2026-11-30'),
      ],
    });

    const rows = computeReorder(ds, baseDate, settings);

    expect(rows.map((row) => row.sku)).toEqual(['__proto__', sku]);
    expect(rows[0]).toMatchObject({
      name: null, lead_time_days: null, moq: null, stock: 35, daily_demand: 1, status: 'no_lead_time',
    });
    expect(rows[1]).toMatchObject({ available: 300, inbound: 50, stock: 350 });
  });

  it('재고 행이 없으면 빈 목록을 반환한다', () => {
    const ds = dataset({ products: [product(sku)], amazon_sales: [sale(sku, 28)] });

    expect(computeReorder(ds, baseDate, settings)).toEqual([]);
  });

  it('리드타임이 없고 수요와 재고가 있으면 리드타임 없음이며 기준 일수와 추천 수량은 null이다', () => {
    const ds = dataset({
      products: [product(sku, { lead_time_days: null, moq: 500 })],
      inventory: [snapshot(sku, 1)],
      amazon_sales: [sale(sku, 28)],
    });

    expect(computeReorder(ds, baseDate, settings)[0]).toMatchObject({
      days_of_cover: 1,
      threshold_days: null,
      suggested_qty: null,
      status: 'no_lead_time',
    });
  });

  it.each([
    [0, 28, 'stockout'],
    [30, 0, 'no_demand'],
    [0, 0, 'no_demand'],
  ] as const)('리드타임이 없어도 재고 %i개와 28일 수요 %i개로 %s를 우선 판정한다', (available, units, status) => {
    const ds = dataset({
      products: [product(sku, { lead_time_days: null })],
      inventory: [snapshot(sku, available)],
      amazon_sales: [sale(sku, units)],
    });

    expect(computeReorder(ds, baseDate, settings)[0]).toMatchObject({ status });
  });

  it.each([
    { label: '판매·입고가 없으면', date: baseDate, sales: [] },
    { label: '기준일이 없으면', date: null, sales: [sale(sku, 28)] },
  ])('$label 재고가 0이어도 수요 없음으로 판정한다', ({ date, sales }) => {
    const ds = dataset({ products: [product(sku)], inventory: [snapshot(sku, 0)], amazon_sales: sales });

    expect(computeReorder(ds, date, settings)[0]).toMatchObject({
      daily_demand: 0,
      days_of_cover: null,
      threshold_days: 59,
      suggested_qty: null,
      status: 'no_demand',
    });
  });

  it('수요가 있고 재고가 0이면 소진 예상일 0일인 품절로 판정한다', () => {
    const ds = dataset({
      products: [product(sku, { lead_time_days: 0 })],
      inventory: [snapshot(sku, 0)],
      amazon_sales: [sale(sku, 56)],
    });

    expect(computeReorder(ds, baseDate, settings)[0]).toMatchObject({
      days_of_cover: 0,
      threshold_days: 14,
      suggested_qty: 120,
      status: 'stockout',
    });
  });

  it.each([52, 60])('품절 위험이고 재고 %i개에서 계산 수량이 0 이하면 MOQ가 있어도 추천하지 않는다', (available) => {
    const ds = dataset({
      products: [product(sku, { moq: 500 })],
      inventory: [snapshot(sku, available)],
      amazon_sales: [sale(sku, 28)],
    });

    expect(computeReorder(ds, baseDate, { ...settings, safety_days: 60, target_days: 7 })[0])
      .toMatchObject({ suggested_qty: null, status: 'risk' });
  });

  it('재고 상태가 정상이면 계산식으로 양수가 나와도 발주 수량을 추천하지 않는다', () => {
    const ds = dataset({
      products: [product(sku)],
      inventory: [snapshot(sku, 70)],
      amazon_sales: [sale(sku, 28)],
    });

    expect(computeReorder(ds, baseDate, settings)[0]).toMatchObject({ suggested_qty: null, status: 'ok' });
  });

  it.each([
    { units: 116, suggestedQty: 425 },
    { units: 117, suggestedQty: 429 },
  ])('판매 $units개에서 부동소수점 오차를 보정하고 추천 수량 $suggestedQty개를 계산한다', ({ units, suggestedQty }) => {
    const ds = dataset({
      products: [product(sku)], inventory: [snapshot(sku, 10)], amazon_sales: [sale(sku, units)],
    });

    expect(computeReorder(ds, baseDate, settings)[0].suggested_qty).toBe(suggestedQty);
  });

  it('품절, 소진 빠른 위험, 리드타임 없음, 정상, 수요 없음 순으로 정렬하고 동률은 SKU순으로 정렬한다', () => {
    const missingLeadTime = ['Z-리드타임 없음', 'A-리드타임 없음'];
    const inventory = [
      snapshot('A-수요 없음', 30), snapshot('Z-정상', 59), snapshot('A-위험', 50), snapshot('Z-품절', 0),
      snapshot('Z-위험', 20), snapshot('B-위험', 20), snapshot('A-품절', 0), snapshot('A-정상', 90),
      snapshot(missingLeadTime[0], 1), snapshot(missingLeadTime[1], 100),
    ];
    const ds = dataset({
      inventory,
      products: inventory.map((row) => missingLeadTime.includes(row.sku)
        ? product(row.sku, { lead_time_days: null })
        : product(row.sku)),
      amazon_sales: inventory.slice(1).map((row) => sale(row.sku, 28)),
    });

    const rows = computeReorder(ds, baseDate, settings);

    expect(rows.map(({ sku, status }) => [sku, status])).toEqual([
      ['A-품절', 'stockout'], ['Z-품절', 'stockout'], ['B-위험', 'risk'], ['Z-위험', 'risk'],
      ['A-위험', 'risk'], ['A-리드타임 없음', 'no_lead_time'], ['Z-리드타임 없음', 'no_lead_time'],
      ['A-정상', 'ok'], ['Z-정상', 'ok'], ['A-수요 없음', 'no_demand'],
    ]);
  });
});

describe('stockoutGapDays', () => {
  it.each([
    [9.27, 40, 31],
    [9.99, 40, 31],
    [0, 36, 36],
    [0.5, 40, 40],
    [40, 40, 0],
    [40.5, 40, 0],
    [50, 40, 0],
    [0, 0, 0],
    [null, 40, null],
    [9.27, null, null],
  ])('소진 예상일이 %s일이고 리드타임이 %s일이면 품절 예상 일수는 %s이다', (daysOfCover, leadTime, expected) => {
    expect(stockoutGapDays({ days_of_cover: daysOfCover, lead_time_days: leadTime })).toBe(expected);
  });
});

describe('reliesOnInbound', () => {
  it.each([
    [0, 500, 40, true],
    [50, 450, 40, true],
    [399, 100, 40, true],
    [400, 100, 40, false],
    [500, 0, 40, false],
    [0, 0, 40, false],
    [0, 50, 0, true],
    [10, 50, 0, false],
    [0, 500, null, false],
  ])('가용 %i개, 입고 예정 %i개, 리드타임 %s일이면 입고 예정 의존은 %s이다',
    (available, inbound, lead_time_days, expected) => {
      expect(reliesOnInbound({ available, inbound, daily_demand: 10, lead_time_days })).toBe(expected);
    });

  it.each([
    [116, 7, 29],
    [58, 14, 29],
    [36, 21, 27],
  ])('28일 수요가 %i개이고 리드타임이 %i일이면 가용 %i개가 경계다', (demand, lead_time_days, available) => {
    const row = { available, inbound: 10, daily_demand: demand / 28, lead_time_days };

    expect(reliesOnInbound(row)).toBe(false);
    expect(reliesOnInbound({ ...row, available: available - 1 })).toBe(true);
  });
});

describe('findSkusMissingFromInventory', () => {
  it('이전 날짜에만 재고 행이 있는 판매 SKU를 경고 대상으로 반환한다', () => {
    const ds = dataset({
      products: [product('A'), product('B')],
      inventory: [snapshot('A', 100), snapshot('B', 50, 0, '2026-11-28')],
      amazon_sales: [sale('A', 28), sale('B', 28)],
    });

    expect(findSkusMissingFromInventory(ds, baseDate)).toEqual({ snapshot_date: baseDate, skus: ['B'] });
    expect(computeReorder(ds, baseDate, settings).map((row) => row.sku)).toEqual(['A']);
  });

  it('쿠팡 입고만 있는 SKU와 상품 마스터에 없는 SKU를 중복 없이 오름차순으로 반환한다', () => {
    const ds = dataset({
      products: [product('A'), product('B')],
      inventory: [snapshot('A', 100)],
      amazon_sales: [sale('__proto__', 1), sale('__proto__', 2)],
      coupang_po: [order('PO-1', { sku: 'B', received_date: '2026-11-02' })],
    });

    expect(findSkusMissingFromInventory(ds, baseDate)).toEqual({ snapshot_date: baseDate, skus: ['B', '__proto__'] });
  });

  it('기준일을 포함한 28일 동안 수요가 양수인 SKU만 반환한다', () => {
    const ds = dataset({
      products: [product('NO-DEMAND')],
      inventory: [snapshot('A', 100)],
      amazon_sales: [
        sale('FIRST-DAY', 1, '2026-11-02'), sale('LAST-DAY', 1), sale('ZERO', 0),
        sale('TOO-EARLY', 1, '2026-11-01'), sale('TOO-LATE', 1, '2026-11-30'),
      ],
      coupang_po: [
        order('PO-EARLY', { sku: 'TOO-EARLY', received_date: '2026-11-01' }),
        order('PO-LATE', { sku: 'TOO-LATE', received_date: '2026-11-30' }),
        order('PO-UNDATED', { sku: 'UNDATED', received_date: null }),
        order('PO-ZERO', { sku: 'ZERO', received_qty: 0 }),
      ],
    });

    expect(findSkusMissingFromInventory(ds, baseDate)).toEqual({
      snapshot_date: baseDate,
      skus: ['FIRST-DAY', 'LAST-DAY'],
    });
  });

  it('재고 파일이 비었거나 기준일이 없으면 null을 반환한다', () => {
    const sales = { amazon_sales: [sale('B', 1)] };

    expect(findSkusMissingFromInventory(dataset(sales), baseDate)).toBeNull();
    expect(findSkusMissingFromInventory(dataset({ ...sales, inventory: [snapshot('A', 100)] }), null)).toBeNull();
  });

  it('모든 수요 SKU가 최신 재고에 있으면 수량이 0인 행도 포함해 누락 없음으로 판정한다', () => {
    const ds = dataset({
      inventory: [snapshot(sku, 0)],
      amazon_sales: [sale(sku, 1)],
    });

    expect(findSkusMissingFromInventory(ds, baseDate)).toBeNull();
  });
});

describe('computeOverdue', () => {
  it('예정일이 지난 미입고 수량을 계산하고 지연 일수 내림차순과 발주 ID 오름차순으로 정렬한다', () => {
    const ds = dataset({
      products: [product(sku)],
      coupang_po: [
        order('PO-C'),
        order('PO-오늘', { expected_date: baseDate }),
        order('PO-미래', { expected_date: '2026-11-30' }),
        order('PO-완납', { received_qty: 300 }),
        order('PO-초과', { received_qty: 301 }),
        order('PO-Z', { sku: '미등록', expected_date: '2026-11-20', received_date: null, received_qty: 0 }),
        order('PO-A'),
      ],
    });

    const rows = computeOverdue(ds, baseDate);

    expect(rows.map((row) => row.po_id)).toEqual(['PO-Z', 'PO-A', 'PO-C']);
    expect(rows[0]).toMatchObject({ name: null, shortfall_qty: 300, days_overdue: 9 });
    expect(rows[1]).toEqual({
      po_id: 'PO-A',
      sku,
      name: '코팅 시트',
      expected_date: '2026-11-25',
      confirmed_qty: 300,
      received_qty: 180,
      shortfall_qty: 120,
      days_overdue: 4,
    });
  });

  it('기준일이 없으면 빈 목록을 반환한다', () => {
    expect(computeOverdue(dataset({ coupang_po: [order('PO-A')] }), null)).toEqual([]);
  });
});
