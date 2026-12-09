import { describe, expect, it } from 'vitest';
import type { SettlementLine } from '@/types';
import { computeSettlementSummary } from './settlement';

function line(
  settlementId: string,
  postedDate: string,
  amountType: SettlementLine['amount_type'],
  amountUsd: number,
  sku: string | null = null,
): SettlementLine {
  return {
    settlement_id: settlementId,
    posted_date: postedDate,
    sku,
    amount_type: amountType,
    amount_usd: amountUsd,
  };
}

describe('computeSettlementSummary', () => {
  it('섞여 있는 행을 정산 ID별로 모아 기간과 부호를 유지한 금액을 계산한다', () => {
    const lines = [
      line('ST-2', '2026-11-18', 'refund', -5),
      line('ST-1', '2026-11-05', 'sales', 100, 'SKU-1'),
      line('ST-2', '2026-11-12', 'sales', 220.25, 'SKU-1'),
      line('ST-1', '2026-11-06', 'other', 3),
      line('ST-2', '2026-11-16', 'referral_fee', -20.5, 'SKU-1'),
      line('ST-1', '2026-11-02', 'sales', 50, 'SKU-2'),
      line('ST-2', '2026-11-20', 'other', -2),
      line('ST-1', '2026-11-07', 'fba_fee', -15, 'SKU-2'),
      line('ST-2', '2026-11-19', 'fba_fee', -10.25, 'SKU-1'),
      line('ST-1', '2026-11-04', 'refund', -2),
    ];

    expect(computeSettlementSummary(lines)).toEqual([
      {
        settlement_id: 'ST-2', start: '2026-11-12', end: '2026-11-20',
        sales_usd: 220.25, fees_usd: -30.75, refund_usd: -5, other_usd: -2, total_usd: 182.5,
      },
      {
        settlement_id: 'ST-1', start: '2026-11-02', end: '2026-11-07',
        sales_usd: 150, fees_usd: -15, refund_usd: -2, other_usd: 3, total_usd: 136,
      },
    ]);
  });

  it('종료일 내림차순으로 정렬하고 종료일이 같으면 정산 ID 순으로 정렬한다', () => {
    const lines = [
      line('ST-2', '2026-11-14', 'sales', 100),
      line('ST-1', '2026-11-07', 'sales', 200),
      line('ST-10', '2026-11-14', 'sales', 300),
    ];

    expect(computeSettlementSummary(lines).map(({ settlement_id }) => settlement_id)).toEqual([
      'ST-10', 'ST-2', 'ST-1',
    ]);
  });

  it('항목별 합을 센트 단위로 반올림하고 반올림한 금액으로 합계를 계산한다', () => {
    const postedDate = '2026-11-07';
    const lines = [
      line('ST-1', postedDate, 'sales', 0.1),
      line('ST-1', postedDate, 'sales', 0.2),
      line('ST-1', postedDate, 'referral_fee', -0.006),
      line('ST-1', postedDate, 'fba_fee', -0.006),
      line('ST-1', postedDate, 'refund', -0.006),
      line('ST-1', postedDate, 'other', 0.004),
    ];

    expect(computeSettlementSummary(lines)).toMatchObject([
      { sales_usd: 0.3, fees_usd: -0.01, refund_usd: -0.01, other_usd: 0, total_usd: 0.28 },
    ]);
  });

  it('판매, 수수료, 환불이 상쇄되는 정산의 합계를 양의 0으로 반환한다', () => {
    const postedDate = '2026-11-07';
    const [row] = computeSettlementSummary([
      line('ST-1', postedDate, 'sales', 0.3),
      line('ST-1', postedDate, 'referral_fee', -0.1),
      line('ST-1', postedDate, 'refund', -0.2),
    ]);

    expect(Object.is(row.total_usd, -0)).toBe(false);
    expect(row.total_usd).toBe(0);
  });

  it('센트 단위로 반올림하면 0이 되는 환불액을 양의 0으로 반환한다', () => {
    const [row] = computeSettlementSummary([line('ST-1', '2026-11-07', 'refund', -0.004)]);

    expect(Object.is(row.refund_usd, -0)).toBe(false);
    expect(row.refund_usd).toBe(0);
  });

  it('정산에 없는 항목은 0으로 채운다', () => {
    const lines = [line('__proto__', '2026-11-07', 'refund', -2.5)];

    expect(computeSettlementSummary(lines)).toEqual([
      {
        settlement_id: '__proto__', start: '2026-11-07', end: '2026-11-07',
        sales_usd: 0, fees_usd: 0, refund_usd: -2.5, other_usd: 0, total_usd: -2.5,
      },
    ]);
  });

  it('정산 행이 없으면 빈 배열을 반환한다', () => {
    expect(computeSettlementSummary([])).toEqual([]);
  });
});
