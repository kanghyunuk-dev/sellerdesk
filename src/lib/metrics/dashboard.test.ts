import { describe, expect, it } from 'vitest';
import { formatKrw, formatWeek } from '@/lib/format';
import { generateSample, SAMPLE_END_DATE } from '@/lib/sample/generate';
import type { AmazonAd, AmazonSale, CoupangPO, Dataset, InventorySnapshot, Product } from '@/types';
import { computeDashboard } from './dashboard';
import { DEFAULT_SETTINGS } from './settings';
import { computeKpis, computeSkuRows } from './sku';

const week = { start: '2026-11-23', end: '2026-11-29' };
const prevWeek = { start: '2026-11-16', end: '2026-11-22' };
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
    unit_cost_krw: 1_400,
    amazon_landing_cost_krw: null,
    coupang_inbound_cost_krw: null,
    lead_time_days: 40,
    moq: null,
    amazon_referral_rate: 0.1,
    amazon_fba_fee_usd: 2,
    coupang_supply_price_krw: 10_000,
    ...overrides,
  };
}

function sale(code: string, units: number, date = week.end): AmazonSale {
  return { sku: code, date, units_ordered: units, ordered_product_sales_usd: units * 10 };
}

function ad(code: string, spendUsd: number, salesUsd: number, date = week.end): AmazonAd {
  return { sku: code, date, spend_usd: spendUsd, sales_usd: salesUsd };
}

function snapshot(code: string, available: number, date = week.end): InventorySnapshot {
  return { sku: code, snapshot_date: date, available, inbound: 0 };
}

function order(id: string, overrides: Partial<CoupangPO> = {}): CoupangPO {
  return {
    po_id: id,
    sku,
    confirmed_qty: 1_200,
    received_qty: 0,
    expected_date: '2026-11-25',
    received_date: null,
    ...overrides,
  };
}

describe('computeDashboard', () => {
  it('샘플의 결론과 3줄 요약에 아마존 증감, 쿠팡 매출, 품절 전망을 담는다', () => {
    const { report, summary } = computeDashboard(generateSample(), DEFAULT_SETTINGS);

    expect(report?.current.amazon_profit_krw).toBe(6_925_184);
    expect(report?.previous?.amazon_profit_krw).toBe(7_492_764);
    expect(report?.headline).toBe(
      '전주 대비 매출 +23.3%(아마존 −0.1%), 순이익 +26.4%(아마존 −7.6%). 결정할 일 3건(발주 1, 광고 축소 1, 쿠팡 미납 1).',
    );
    expect(summary).toEqual([
      '11/23~11/29 매출 24,825,330원, 순이익 9,471,584원(마진율 38.2%). 전주 대비 매출 +23.3%(아마존 −0.1%), 순이익 +26.4%(아마존 −7.6%). 쿠팡 매출은 입고된 주에 잡히며 4,708,800원(전주 0원)입니다.',
      '품절·품절 위험 SKU는 1개입니다. 가장 급한 SKU는 코팅 시트 20매(소진 예상 9일)입니다. 리드타임이 40일이라 입고 예정 재고가 제때 들어오고 바로 발주해도 약 31일간 품절이 예상됩니다.',
      '광고 손실 SKU는 1개, 쿠팡 미납은 1건입니다.',
    ]);
  });

  it.each([
    [0, 700, 43, '입고 예정 재고가 제때 들어오면, 바로 발주해 그 재고가 떨어지기 전에 입고할 수 있습니다.'],
    [700, 0, 43, '바로 발주하면 품절 전에 입고할 수 있습니다.'],
    [0, 600, 37, '리드타임이 40일이라 입고 예정 재고가 제때 들어오고 바로 발주해도 약 3일간 품절이 예상됩니다.'],
    [600, 0, 37, '리드타임이 40일이라 바로 발주해도 약 3일간 품절이 예상됩니다.'],
  ])('샘플 OF-LAM20의 가용 재고가 %i개, 입고 예정 재고가 %i개일 때 요약에 품절 전망을 표시한다',
    (available, inbound, daysOfCover, outlook) => {
      const sample = generateSample();
      sample.inventory = sample.inventory.map((row) => (
        row.sku === 'OF-LAM20' ? { ...row, available, inbound } : row
      ));
      const { summary } = computeDashboard(sample, DEFAULT_SETTINGS);

      expect(summary[1]).toBe(`품절·품절 위험 SKU는 1개입니다. 가장 급한 SKU는 코팅 시트 20매(소진 예상 ${daysOfCover}일)입니다. ${outlook}`);
    });

  it('샘플에서 아마존 이익을 모르는 SKU가 있으면 결론과 요약에서 아마존 증감을 뺀다', () => {
    const sample = generateSample();
    sample.products = sample.products.map((product) => (
      product.sku === 'OF-LAM100' ? { ...product, amazon_fba_fee_usd: null } : product
    ));
    const { report, summary } = computeDashboard(sample, DEFAULT_SETTINGS);

    expect(report?.current.amazon_profit_krw).toBeNull();
    expect(report?.previous?.amazon_profit_krw).toBeNull();
    expect(report?.headline).toBe(
      '전주 대비 매출 +23.3%, 순이익 +29.5%. 결정할 일 3건(발주 1, 광고 축소 1, 쿠팡 미납 1).',
    );
    expect(summary[0]).not.toContain('(아마존');
    expect(summary[0]).toMatch(/쿠팡 매출은 입고된 주에 잡히며 4,708,800원\(전주 0원\)입니다\.$/);
  });

  it('샘플의 기본 설정에서는 OF-LAM20에만 수량을 추천하고 리포트에서도 발주 1건을 센다', () => {
    const { reorder, report } = computeDashboard(generateSample(), DEFAULT_SETTINGS);

    expect(reorder.filter(({ suggested_qty }) => suggested_qty !== null)).toMatchObject([
      { sku: 'OF-LAM20', status: 'risk', suggested_qty: 1_468 },
    ]);
    expect(reorder.find(({ sku }) => sku === 'OF-LAM100')).toMatchObject({ status: 'ok', suggested_qty: null });
    expect(report?.reorder.map(({ sku }) => sku)).toEqual(['OF-LAM20']);
  });

  it('샘플의 안전재고를 60일로 늘리면 두 품절 위험 SKU에만 수량을 추천한다', () => {
    const { reorder } = computeDashboard(generateSample(), { ...DEFAULT_SETTINGS, safety_days: 60 });

    expect(reorder.filter(({ suggested_qty }) => suggested_qty !== null)).toMatchObject([
      { sku: 'OF-LAM20', status: 'risk', suggested_qty: 1_468 },
      { sku: 'OF-LAM100', status: 'risk', suggested_qty: 500, moq: 500 },
    ]);
  });

  it('샘플의 주별 추세 12개를 계산하고 마지막 주는 리포트 KPI와 일치한다', () => {
    const { report, trend } = computeDashboard(generateSample(), DEFAULT_SETTINGS);
    const { revenue_krw, amazon_revenue_krw, coupang_revenue_krw, profit_krw } = report!.current;

    expect(trend).toHaveLength(12);
    expect(trend.at(-1)).toEqual({ week_start: week.start, revenue_krw, amazon_revenue_krw, coupang_revenue_krw, profit_krw });
  });

  it('샘플 정산을 최신 종료일부터 보여 주고 각 합계를 센트 단위로 계산한다', () => {
    const { settlement } = computeDashboard(generateSample(), DEFAULT_SETTINGS);

    expect(settlement).not.toHaveLength(0);
    expect(settlement[0]?.end).toBe(SAMPLE_END_DATE);
    for (const { sales_usd, fees_usd, refund_usd, other_usd, total_usd } of settlement) {
      expect(total_usd).toBe(Math.round((sales_usd + fees_usd + refund_usd + other_usd) * 100) / 100);
    }
  });

  it('정산 파일만 있어도 기준일 없는 대시보드에 정산을 요약한다', () => {
    const model = computeDashboard(dataset({
      amazon_settlement: [
        { settlement_id: 'S-1', posted_date: '2026-11-03', sku, amount_type: 'sales', amount_usd: 45.5 },
        { settlement_id: 'S-1', posted_date: '2026-11-10', sku: null, amount_type: 'refund', amount_usd: -5.5 },
      ],
    }), DEFAULT_SETTINGS);

    expect(model).toMatchObject({ base_date: null, week: null, report: null });
    expect(model.settlement).toEqual([
      {
        settlement_id: 'S-1', start: '2026-11-03', end: '2026-11-10',
        sales_usd: 45.5, fees_usd: 0, refund_usd: -5.5, other_usd: 0, total_usd: 40,
      },
    ]);
  });

  it('샘플 정산 파일을 빼도 리포트 KPI와 SKU 성과, 경고가 같다', () => {
    const sample = generateSample();
    const withSettlement = computeDashboard(sample, DEFAULT_SETTINGS);
    const withoutSettlement = computeDashboard({ ...sample, amazon_settlement: [] }, DEFAULT_SETTINGS);

    expect(withSettlement.report).not.toBeNull();
    expect(withoutSettlement.report?.current).toEqual(withSettlement.report?.current);
    expect(withoutSettlement.sku_rows).toEqual(withSettlement.sku_rows);
    expect(withoutSettlement.warnings).toEqual(withSettlement.warnings);
    expect(withoutSettlement.settlement).toEqual([]);
  });

  it.each([
    { saleDate: '2026-11-28', adDate: week.end },
    { saleDate: week.end, adDate: '2026-11-28' },
  ])('판매일 $saleDate와 광고일 $adDate 중 늦은 일요일로 완성 주를 정한다', ({ saleDate, adDate }) => {
    const model = computeDashboard(dataset({
      products: [product(sku)],
      amazon_sales: [sale(sku, 10, saleDate)],
      amazon_ads: [ad(sku, 0, 0, adDate)],
      amazon_settlement: [{ settlement_id: 'S-1', posted_date: '2026-12-02', sku, amount_type: 'sales', amount_usd: 100 }],
      inventory: [snapshot(sku, 500, '2026-12-01')],
      coupang_po: [order('PO-1', { expected_date: '2026-12-03' })],
    }), DEFAULT_SETTINGS);

    expect(model).toMatchObject({ base_date: week.end, week, trend: [] });
    expect(model.settlement).toEqual([
      {
        settlement_id: 'S-1', start: '2026-12-02', end: '2026-12-02',
        sales_usd: 100, fees_usd: 0, refund_usd: 0, other_usd: 0, total_usd: 100,
      },
    ]);
    expect(model.report).toMatchObject({ week, prev_week: prevWeek, previous: null, change: null });
    expect(model.sku_rows).toEqual(model.report?.sku_rows);
    expect(model.summary).toEqual([
      '11/23~11/29 매출 140,000원, 순이익 84,000원(마진율 60.0%). 전주 데이터 없음.',
      '품절·품절 위험 SKU는 없습니다.',
      '광고 손실 SKU와 쿠팡 미납은 없습니다.',
    ]);
  });

  it('판매와 광고가 모두 없으면 기준일과 리포트가 없고 미납도 계산하지 않는다', () => {
    const model = computeDashboard(dataset({
      products: [product(sku)],
      inventory: [snapshot(sku, 0)],
      coupang_po: [order('PO-1', { received_qty: 28, received_date: week.start })],
    }), DEFAULT_SETTINGS);

    expect(model).toMatchObject({
      base_date: null,
      week: null,
      report: null,
      summary: [],
      trend: [],
      sku_rows: [],
      reorder: [{ sku, status: 'no_demand' }],
      overdue: [],
      actions: [],
      warnings: [],
    });
    expect(model.coverage.amazon_sales).toEqual({ rows: 0, start: null, end: null });
    expect(model.coverage.amazon_ads).toEqual({ rows: 0, start: null, end: null });
  });

  it('토요일까지 판매·광고가 진행 중이면 리포트 없이 발주와 미납을 보여 준다', () => {
    const model = computeDashboard(dataset({
      products: [product(sku, { unit_cost_krw: null })],
      amazon_sales: [sale(sku, 28, '2026-11-25')],
      amazon_ads: [ad(sku, 10, 0, '2026-11-28')],
      inventory: [snapshot(sku, 0, '2026-11-28')],
      coupang_po: [order('PO-1', { expected_date: '2026-11-20', received_qty: 1, received_date: prevWeek.end })],
    }), DEFAULT_SETTINGS);

    expect(model).toMatchObject({
      base_date: '2026-11-28',
      week: prevWeek,
      report: null,
      summary: [],
      trend: [],
      sku_rows: [],
      reorder: [{ sku, status: 'stockout' }],
      overdue: [{ po_id: 'PO-1' }],
      warnings: [],
    });
    expect(model.actions.map(({ kind }) => kind)).toEqual(['stockout', 'coupang_overdue']);
  });

  it('각 주의 판매와 광고로 KPI 및 전주 대비를 계산한다', () => {
    const model = computeDashboard(dataset({
      products: [product(sku)],
      amazon_sales: [sale(sku, 5, prevWeek.end), sale(sku, 10, week.start)],
      amazon_ads: [ad(sku, 10, 100), ad(sku, 10, 100, prevWeek.start)],
    }), DEFAULT_SETTINGS);

    expect(model.report?.current).toEqual({
      revenue_krw: 140_000, amazon_revenue_krw: 140_000, coupang_revenue_krw: 0,
      profit_krw: 70_000, amazon_profit_krw: 70_000, margin: 0.5, ad_spend_krw: 14_000,
    });
    expect(model.report?.previous).toEqual({
      revenue_krw: 70_000, amazon_revenue_krw: 70_000, coupang_revenue_krw: 0,
      profit_krw: 28_000, amazon_profit_krw: 28_000, margin: 0.4, ad_spend_krw: 14_000,
    });
    expect(model.report?.change).toEqual({
      revenue_krw: 1, profit_krw: 1.5, margin_pp: expect.closeTo(0.1), ad_spend_krw: 0,
    });
  });

  it('샘플의 전주 SKU 행을 리포트에 포함하고 같은 행으로 전주 KPI를 계산한다', () => {
    const sample = generateSample();
    const report = computeDashboard(sample, DEFAULT_SETTINGS).report!;

    expect(report.prev_sku_rows).toEqual(computeSkuRows(sample, report.prev_week, DEFAULT_SETTINGS.fx_krw_per_usd));
    expect(report.previous).toEqual(computeKpis(report.prev_sku_rows));
  });

  it('전주 판매·광고·쿠팡 입고가 없으면 전주 SKU 행과 KPI를 비워 둔다', () => {
    const { report } = computeDashboard(dataset({
      products: [product(sku)],
      amazon_sales: [sale(sku, 10)],
      amazon_ads: [ad(sku, 10, 100)],
      coupang_po: [order('PO-1', { received_qty: 1_200, received_date: week.end })],
    }), DEFAULT_SETTINGS);

    expect(report).toMatchObject({ prev_sku_rows: [], previous: null });
  });

  it('광고 행만 있는 주도 리포트와 전주 비교에 포함한다', () => {
    const model = computeDashboard(dataset({
      products: [product(sku)],
      amazon_ads: [ad(sku, 5, 0), ad(sku, 0, 0, prevWeek.end)],
    }), DEFAULT_SETTINGS);

    expect(model.report).toMatchObject({
      current: { revenue_krw: 0, profit_krw: -7_000 },
      previous: { revenue_krw: 0, profit_krw: 0 },
      change: { revenue_krw: null, profit_krw: null },
    });
  });

  it('확인 필요 항목을 우선순위대로 정리하고 근거 문구와 링크를 만든다', () => {
    const model = computeDashboard(dataset({
      products: [
        product('RISK-A', { name: '라벨 스티커' }),
        product('RISK-Z', { name: '코팅 시트' }),
        product('AD/LOSS', { name: '펫 브러시' }),
        product('AD-ZERO', { name: '배변봉투' }),
      ],
      amazon_sales: [sale('OUT/1', 90), sale('RISK-A', 28), sale('RISK-Z', 28), sale('AD/LOSS', 10)],
      amazon_ads: [ad('AD-ZERO', 5, 0), ad('AD/LOSS', 52, 65)],
      inventory: [snapshot('RISK-A', 24), snapshot('RISK-Z', 5), snapshot('OUT/1', 0), snapshot('AD-ZERO', 50)],
      coupang_po: [order('PO/1', { sku: 'RISK-A' })],
    }), { ...DEFAULT_SETTINGS, safety_days: 10 });

    expect(model.reorder.map((row) => row.sku)).toEqual(['OUT/1', 'RISK-Z', 'RISK-A', 'AD-ZERO']);
    expect(model.report?.reorder.map((row) => row.sku)).toEqual(['OUT/1', 'RISK-Z', 'RISK-A']);
    expect(model.report?.ad_loss.map((row) => row.sku)).toEqual(['AD/LOSS', 'AD-ZERO']);
    expect(model.report?.overdue).toEqual(model.overdue);
    const report = model.report!;
    expect(report.headline).toBe(
      `${formatWeek(week)} 매출 ${formatKrw(report.current.revenue_krw)}, 순이익 ${formatKrw(report.current.profit_krw)}`
      + '. 결정할 일 6건(발주 3, 광고 축소 2, 쿠팡 미납 1).',
    );
    expect(model.actions).toEqual([
      {
        kind: 'stockout', sku: 'OUT/1', name: null,
        detail: '재고 0개 · 일평균 수요 3.2개', href: '/inventory#sku-OUT%2F1',
      },
      {
        kind: 'stockout_risk', sku: 'RISK-Z', name: '코팅 시트',
        detail: '소진 예상 5일 < 리드타임 40일 + 안전재고 10일', href: '/inventory#sku-RISK-Z',
      },
      {
        kind: 'stockout_risk', sku: 'RISK-A', name: '라벨 스티커',
        detail: '소진 예상 24일 < 리드타임 40일 + 안전재고 10일', href: '/inventory#sku-RISK-A',
      },
      {
        kind: 'ad_loss', sku: 'AD/LOSS', name: '펫 브러시',
        detail: 'ACoS 80.0% > 손익분기 60.0%', href: '/sku#sku-AD%2FLOSS',
      },
      {
        kind: 'ad_loss', sku: 'AD-ZERO', name: '배변봉투',
        detail: '광고 매출 없이 광고비 지출', href: '/sku#sku-AD-ZERO',
      },
      {
        kind: 'coupang_overdue', sku: 'RISK-A', name: '라벨 스티커',
        detail: 'PO/1 · 1,200개 미입고 · 4일 지연', href: '/inventory#po-PO%2F1',
      },
    ]);
  });

  it('기준 일수에 가까운 소진 예상일을 품절 위험 근거와 요약에서 내림한다', () => {
    const model = computeDashboard(dataset({
      products: [product(sku)],
      amazon_sales: [sale(sku, 196)],
      inventory: [snapshot(sku, 375)],
    }), DEFAULT_SETTINGS);

    expect(model.reorder).toMatchObject([{ status: 'risk', days_of_cover: expect.closeTo(53.57) }]);
    expect(model.actions).toMatchObject([{
      kind: 'stockout_risk', detail: '소진 예상 53일 < 리드타임 40일 + 안전재고 14일',
    }]);
    expect(model.summary[1]).toBe(
      '품절·품절 위험 SKU는 1개입니다. 가장 급한 SKU는 코팅 시트(소진 예상 53일)입니다. 바로 발주하면 품절 전에 입고할 수 있습니다.',
    );
  });

  it('소진 예상일이 0.5일이면 품절 위험 근거와 요약에 1일 미만으로 표시한다', () => {
    const model = computeDashboard(dataset({
      products: [product(sku)],
      amazon_sales: [sale(sku, 280)],
      inventory: [snapshot(sku, 5)],
    }), DEFAULT_SETTINGS);

    expect(model.reorder).toMatchObject([{ status: 'risk', daily_demand: 10, days_of_cover: 0.5 }]);
    expect(model.actions).toMatchObject([{
      kind: 'stockout_risk', detail: '소진 예상 1일 미만 < 리드타임 40일 + 안전재고 14일',
    }]);
    expect(model.summary[1]).toBe(
      '품절·품절 위험 SKU는 1개입니다. 가장 급한 SKU는 코팅 시트(소진 예상 1일 미만)입니다. 리드타임이 40일이라 바로 발주해도 약 40일간 품절이 예상됩니다.',
    );
  });

  it('상품 마스터가 비면 상품 마스터 필요 경고만 표시한다', () => {
    const model = computeDashboard(dataset({ amazon_sales: [sale(sku, 1)] }), DEFAULT_SETTINGS);

    expect(model.warnings).toEqual(['마진 계산에는 상품 마스터가 필요합니다']);
  });

  it('최신 재고에 없는 판매 SKU를 기존 경고 뒤에 표시하고 발주 대상에서 제외한다', () => {
    const model = computeDashboard(dataset({
      products: [product(sku, { unit_cost_krw: null })],
      amazon_sales: [sale(sku, 28), sale('MISSING-STOCK', 28)],
      inventory: [snapshot(sku, 0), snapshot('MISSING-STOCK', 0, '2026-11-28')],
    }), DEFAULT_SETTINGS);

    expect(model.warnings).toEqual([
      '상품 마스터에 없는 SKU: MISSING-STOCK',
      'SKU-01: 공장 단가 값이 비어 있어 순이익을 계산하지 않았습니다',
      '재고 파일의 최신 날짜(2026-11-29)에 없는 판매 SKU: MISSING-STOCK',
    ]);
    expect(model.reorder.map((row) => row.sku)).toEqual([sku]);
    expect(model.actions.map((item) => item.sku)).toEqual([sku]);
  });

  it('상품 마스터가 비어 있어도 재고 누락 경고를 뒤에 표시한다', () => {
    const model = computeDashboard(dataset({
      amazon_sales: [sale(sku, 1)],
      inventory: [snapshot('OTHER', 100)],
    }), DEFAULT_SETTINGS);

    expect(model.warnings).toEqual([
      '마진 계산에는 상품 마스터가 필요합니다',
      '재고 파일의 최신 날짜(2026-11-29)에 없는 판매 SKU: SKU-01',
    ]);
  });

  it('완성된 주의 리포트가 없어도 재고 누락 경고를 표시한다', () => {
    const model = computeDashboard(dataset({
      products: [product(sku)],
      amazon_sales: [sale(sku, 1, '2026-11-28')],
      inventory: [snapshot('OTHER', 100, '2026-11-28')],
    }), DEFAULT_SETTINGS);

    expect(model.report).toBeNull();
    expect(model.warnings).toEqual([
      '상품 마스터에 없는 SKU: OTHER',
      '재고 파일의 최신 날짜(2026-11-28)에 없는 판매 SKU: SKU-01',
    ]);
  });

  it('SKU 표의 미등록 SKU 뒤에 최신 재고와 쿠팡 미납의 미등록 SKU를 중복 없이 정렬한다', () => {
    const model = computeDashboard(dataset({
      products: [product(sku)],
      amazon_sales: [sale('NEW-A', 1), sale('NEW-Z', 2)],
      inventory: [
        snapshot('NEW-A', 100), snapshot('NEW-Z', 100), snapshot('I-Z', 100), snapshot('SHARED', 100),
        snapshot('OLD-STOCK', 100, '2026-11-28'),
      ],
      coupang_po: [
        order('PO-1', { sku: 'SHARED' }),
        order('PO-2', { sku: 'NEW-Z' }),
        order('PO-3', { sku: 'A-PO' }),
        order('PO-4', { sku: 'FUTURE-PO', expected_date: week.end }),
      ],
    }), DEFAULT_SETTINGS);

    expect(model.warnings).toEqual(['상품 마스터에 없는 SKU: NEW-Z, NEW-A, A-PO, I-Z, SHARED']);
  });

  it('상품 마스터에 없는 SKU 뒤에 등록된 SKU의 원가 누락 경고를 표시한다', () => {
    const model = computeDashboard(dataset({
      products: [product(sku, { unit_cost_krw: null, amazon_fba_fee_usd: null, coupang_supply_price_krw: null })],
      amazon_sales: [sale(sku, 10), sale('NEW-A', 1), sale('NEW-Z', 2)],
      coupang_po: [
        order('PO-1', { received_qty: 500, received_date: week.start }),
        order('PO-2', { received_qty: 700, received_date: week.end }),
        order('PO-3', { received_qty: 300, received_date: prevWeek.end }),
      ],
    }), DEFAULT_SETTINGS);

    expect(model.warnings).toEqual([
      '상품 마스터에 없는 SKU: NEW-Z, NEW-A',
      'SKU-01: 공장 단가, 수수료율·FBA 수수료 값이 비어 있어 순이익을 계산하지 않았습니다',
      'SKU-01: 쿠팡 공급가가 비어 있어 쿠팡 입고 1,200개를 매출과 순이익에 넣지 않았습니다',
    ]);
  });

  it('리포트에서 순이익을 계산할 수 없는 SKU마다 누락 사유를 표시한다', () => {
    const model = computeDashboard(dataset({
      products: [
        product('AD-ONLY', { unit_cost_krw: null, amazon_referral_rate: null, amazon_fba_fee_usd: null }),
        product('MISSING-FEE', { amazon_referral_rate: null }),
        product('MISSING-COST', { unit_cost_krw: null }),
        product('MISSING-PRICE', { coupang_supply_price_krw: null }),
      ],
      amazon_sales: [
        sale('MISSING-FEE', 1),
        { ...sale('MISSING-COST', 0), ordered_product_sales_usd: 10 },
        sale('UNREGISTERED', 1),
      ],
      amazon_ads: [ad('AD-ONLY', 5, 0)],
      coupang_po: [order('PO-1', { sku: 'MISSING-PRICE', received_qty: 1, received_date: week.start })],
    }), DEFAULT_SETTINGS);

    expect(model.report?.sku_rows.map(({ sku, profit_krw }) => [sku, profit_krw])).toEqual([
      ['MISSING-COST', null],
      ['MISSING-FEE', null],
      ['UNREGISTERED', null],
      ['AD-ONLY', -7_000],
      ['MISSING-PRICE', null],
    ]);
    expect(model.warnings).toEqual([
      '상품 마스터에 없는 SKU: UNREGISTERED',
      'MISSING-COST: 공장 단가 값이 비어 있어 순이익을 계산하지 않았습니다',
      'MISSING-FEE: 수수료율·FBA 수수료 값이 비어 있어 아마존 순이익을 계산하지 않았습니다',
      'MISSING-PRICE: 쿠팡 공급가가 비어 있어 쿠팡 입고 1개를 매출과 순이익에 넣지 않았습니다',
    ]);
  });

  it('수요가 있는 등록 SKU의 리드타임 누락을 재고 누락 뒤에 발주 표 순서로 표시한다', () => {
    const model = computeDashboard(dataset({
      products: [
        product(sku),
        product('LEAD-A', { lead_time_days: null }),
        product('LEAD-Z', { lead_time_days: null }),
        product('NO-DEMAND', { lead_time_days: null }),
      ],
      amazon_sales: [sale(sku, 1), sale('LEAD-A', 1), sale('LEAD-Z', 1), sale('UNREGISTERED', 1)],
      inventory: [snapshot('LEAD-A', 100), snapshot('LEAD-Z', 0), snapshot('NO-DEMAND', 100), snapshot('UNREGISTERED', 100)],
    }), DEFAULT_SETTINGS);

    expect(model.warnings).toEqual([
      '상품 마스터에 없는 SKU: UNREGISTERED',
      '재고 파일의 최신 날짜(2026-11-29)에 없는 판매 SKU: SKU-01',
      '리드타임이 비어 있어 품절 위험과 발주 수량을 계산하지 않은 SKU: LEAD-Z, LEAD-A',
    ]);
  });

  it('완성된 주의 리포트가 없어도 품절·쿠팡 미납과 상품 마스터·리드타임 누락을 표시한다', () => {
    const model = computeDashboard(dataset({
      products: [product(sku, { unit_cost_krw: null, lead_time_days: null, coupang_supply_price_krw: null })],
      amazon_sales: [sale(sku, 28, '2026-11-28')],
      inventory: [snapshot(sku, 0, '2026-11-28'), snapshot('STOCK-ONLY', 100, '2026-11-28')],
      coupang_po: [
        order('PO-1', { received_qty: 1_200, received_date: prevWeek.end }),
        order('PO-2', { sku: 'PO-ONLY' }),
      ],
    }), DEFAULT_SETTINGS);

    expect(model.report).toBeNull();
    expect(model.actions.map(({ kind }) => kind)).toEqual(['stockout', 'coupang_overdue']);
    expect(model.warnings).toEqual([
      '상품 마스터에 없는 SKU: PO-ONLY, STOCK-ONLY',
      '리드타임이 비어 있어 품절 위험과 발주 수량을 계산하지 않은 SKU: SKU-01',
    ]);
  });

  it('종류별 행 수와 정렬되지 않은 날짜의 최솟값·최댓값을 반환한다', () => {
    const model = computeDashboard(dataset({
      products: [product(sku)],
      amazon_sales: [sale(sku, 1), sale(sku, 1, '2026-11-01')],
      amazon_ads: [ad(sku, 0, 0, '2026-11-26'), ad(sku, 0, 0, '2026-11-02')],
      amazon_settlement: [
        { settlement_id: 'S-1', posted_date: '2026-11-30', sku, amount_type: 'sales', amount_usd: 100 },
        { settlement_id: 'S-1', posted_date: '2026-11-03', sku, amount_type: 'refund', amount_usd: -10 },
      ],
      inventory: [snapshot(sku, 100, '2026-12-01'), snapshot(sku, 100, '2026-11-04')],
      coupang_po: [
        order('PO-1', { expected_date: '2026-12-02' }),
        order('PO-2', { expected_date: '2026-11-05', received_date: '2026-12-04' }),
      ],
    }), DEFAULT_SETTINGS);

    expect(model.coverage).toEqual({
      products: { rows: 1, start: null, end: null },
      amazon_sales: { rows: 2, start: '2026-11-01', end: week.end },
      amazon_ads: { rows: 2, start: '2026-11-02', end: '2026-11-26' },
      amazon_settlement: { rows: 2, start: '2026-11-03', end: '2026-11-30' },
      inventory: { rows: 2, start: '2026-11-04', end: '2026-12-01' },
      coupang_po: { rows: 2, start: '2026-11-05', end: '2026-12-02' },
    });
  });
});
