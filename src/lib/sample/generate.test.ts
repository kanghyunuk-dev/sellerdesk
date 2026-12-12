import { describe, expect, it } from 'vitest';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { addDays, isValidDate } from '@/lib/metrics/period';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import type { SettlementLine } from '@/types';
import { generateSample, SAMPLE_END_DATE } from './generate';

describe('generateSample', () => {
  it('호출할 때마다 같은 데이터셋을 반환한다', () => {
    expect(generateSample()).toEqual(generateSample());
  });

  it('네 카테고리에 고유한 상품 12개를 만들고 계산에 필요한 마스터를 채운다', () => {
    const { products, coupang_po: orders } = generateSample();
    const skus = new Set(products.map(({ sku }) => sku));
    const coupangSkus = new Set(orders.map(({ sku }) => sku));
    const categoryCounts = new Map<string, number>();

    expect(products).toHaveLength(12);
    expect(skus.size).toBe(12);
    expect(coupangSkus.size).toBe(6);
    expect([...coupangSkus].every((sku) => skus.has(sku))).toBe(true);

    for (const product of products) {
      const category = product.sku.split('-')[0];
      categoryCounts.set(category, (categoryCounts.get(category) ?? 0) + 1);
      expect(product).toMatchObject({
        unit_cost_krw: expect.any(Number),
        amazon_landing_cost_krw: expect.any(Number),
        lead_time_days: expect.any(Number),
        moq: expect.any(Number),
        amazon_referral_rate: expect.any(Number),
        amazon_fba_fee_usd: expect.any(Number),
      });
      if (coupangSkus.has(product.sku)) {
        expect(product).toMatchObject({
          coupang_supply_price_krw: expect.any(Number),
          coupang_inbound_cost_krw: expect.any(Number),
        });
      }
    }
    expect([...categoryCounts.values()]).toEqual([3, 3, 3, 3]);
  });

  it('90일 동안 매일 판매와 광고를 만들고 모든 날짜를 표준 형식으로 기록한다', () => {
    const sample = generateSample();
    const days = Array.from({ length: 90 }, (_, day) => addDays('2026-09-01', day));
    expect(SAMPLE_END_DATE).toBe('2026-11-29');
    expect(days[89]).toBe(SAMPLE_END_DATE);
    for (const rows of [sample.amazon_sales, sample.amazon_ads]) {
      expect([...new Set(rows.map(({ date }) => date))].sort()).toEqual(days);
    }

    const snapshotDates = sample.inventory.map(({ snapshot_date }) => snapshot_date);
    expect(snapshotDates.toSorted().at(-1)).toBe(SAMPLE_END_DATE);
    const dates = [
      ...days,
      ...snapshotDates,
      ...sample.amazon_settlement.map(({ posted_date }) => posted_date),
      ...sample.coupang_po.flatMap(({ expected_date, received_date }) =>
        received_date === null ? [expected_date] : [expected_date, received_date]),
    ];
    expect(dates.filter((date) => !isValidDate(date))).toEqual([]);
    expect(sample.coupang_po.filter(({ received_qty }) => received_qty > 0)
      .every(({ received_date }) => received_date !== null)).toBe(true);
  });

  it('아마존 판매 단가를 9.99~29.99달러 범위로 만든다', () => {
    const { amazon_sales: sales } = generateSample();
    const pricesUsd = sales.map(({ units_ordered, ordered_product_sales_usd }) =>
      Number((ordered_product_sales_usd / units_ordered).toFixed(2)));
    expect(Math.min(...pricesUsd)).toBeGreaterThanOrEqual(9.99);
    expect(Math.max(...pricesUsd)).toBeLessThanOrEqual(29.99);
  });

  it('정산 ID를 2주 단위로 나누고 각 정산의 수수료와 환불을 음수로 기록한다', () => {
    const settlements = new Map<string, SettlementLine[]>();
    for (const row of generateSample().amazon_settlement) {
      const lines = settlements.get(row.settlement_id) ?? [];
      lines.push(row);
      settlements.set(row.settlement_id, lines);
    }

    const datesBySettlement = [];
    for (const lines of settlements.values()) {
      const dates = lines.map(({ posted_date }) => posted_date).sort();
      datesBySettlement.push({ start: dates[0], end: dates[dates.length - 1] });
      expect(new Set(lines.map(({ amount_type }) => amount_type))).toEqual(new Set([
        'sales', 'referral_fee', 'fba_fee', 'refund', 'other',
      ]));
      const deductions = lines.filter(({ amount_type }) =>
        amount_type === 'referral_fee' || amount_type === 'fba_fee' || amount_type === 'refund');
      expect(deductions.every(({ amount_usd }) => amount_usd < 0)).toBe(true);
    }
    expect(datesBySettlement.sort((a, b) => a.start.localeCompare(b.start))).toEqual(
      Array.from({ length: 7 }, (_, period) => ({
        start: addDays('2026-09-01', period * 14),
        end: addDays('2026-09-01', Math.min(period * 14 + 13, 89)),
      })),
    );
  });

  it('직전 완성 주에 광고 손실, 품절 위험, 쿠팡 미납을 한 건씩 보여 준다', () => {
    const model = computeDashboard(generateSample(), DEFAULT_SETTINGS);
    expect(model.base_date).toBe('2026-11-29');
    expect(model.week).toEqual({ start: '2026-11-23', end: '2026-11-29' });
    expect(model.warnings).toEqual([]);
    expect(model.report?.previous).toEqual(expect.any(Object));

    const adLoss = model.sku_rows.filter(({ ad_status }) => ad_status === 'loss');
    expect(adLoss.map(({ sku }) => sku)).toEqual(['AR-PST48']);
    expect(adLoss[0].ad_sales_usd).toBeGreaterThan(0);
    expect(adLoss[0].acos).toBeGreaterThan(adLoss[0].break_even_acos ?? Infinity);
    const otherSkus = model.sku_rows.filter(({ sku }) => sku !== 'AR-PST48');
    expect(otherSkus).toHaveLength(11);
    for (const row of otherSkus) {
      expect(row.ad_status).toBe('ok');
      expect(row.profit_krw).toBeGreaterThan(0);
    }

    const atRisk = model.reorder.filter(({ status }) => status === 'risk');
    expect(atRisk.map(({ sku }) => sku)).toEqual(['OF-LAM20']);
    expect(model.reorder.filter(({ status }) => status === 'ok')).toHaveLength(11);
    expect(model.reorder.filter(({ status }) => status === 'stockout' || status === 'no_demand')).toEqual([]);

    expect(model.overdue).toHaveLength(1);
    const [overdue] = model.overdue;
    expect(overdue).toMatchObject({ po_id: 'PO-2026-11-25-PE-GRIP', sku: 'PE-GRIP', days_overdue: 4 });
    expect(overdue.expected_date < SAMPLE_END_DATE).toBe(true);
    expect(overdue.received_qty).toBeLessThan(overdue.confirmed_qty);
    expect(model.actions.map(({ kind }) => kind)).toEqual(['stockout_risk', 'ad_loss', 'coupang_overdue']);
  });
});
