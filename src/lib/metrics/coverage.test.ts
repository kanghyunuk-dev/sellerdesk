import { describe, expect, it } from 'vitest';
import { generateSample } from '@/lib/sample/generate';
import type { AnyRecord, FileKind } from '@/types';
import { coverageOf } from './coverage';

const dates = ['2026-11-03', '2026-11-01', '2026-11-29'];
const sku = 'SKU-01';
const datedRows = [
  ['amazon_sales', dates.map((date) => ({ date, sku, units_ordered: 2, ordered_product_sales_usd: 19.98 }))],
  ['amazon_ads', dates.map((date) => ({ date, sku, spend_usd: 2, sales_usd: 10 }))],
  ['amazon_settlement', dates.map((posted_date) => ({
    posted_date, sku, settlement_id: 'S-01', amount_type: 'sales', amount_usd: 19.98,
  }))],
  ['inventory', dates.map((snapshot_date) => ({ snapshot_date, sku, available: 10, inbound: 5 }))],
  ['coupang_po', dates.map((expected_date, index) => ({
    expected_date, sku, po_id: `PO-${index}`, confirmed_qty: 10, received_qty: 10, received_date: '2026-12-01',
  }))],
] satisfies [FileKind, AnyRecord[]][];

describe('coverageOf', () => {
  it.each(datedRows)('%s는 양식에 정해진 날짜 필드의 최솟값·최댓값을 쓴다', (kind, rows) => {
    expect(coverageOf(kind, rows)).toEqual({ rows: 3, start: '2026-11-01', end: '2026-11-29' });
  });

  it('상품 마스터는 행 수만 반환한다', () => {
    const products = generateSample().products.slice(0, 2);

    expect(coverageOf('products', products)).toEqual({ rows: 2, start: null, end: null });
  });

  it('빈 배열은 행 수 0과 기간 없음으로 반환한다', () => {
    expect(coverageOf('amazon_sales', [])).toEqual({ rows: 0, start: null, end: null });
  });
});
