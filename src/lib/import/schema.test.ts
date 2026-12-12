import { describe, expect, it } from 'vitest';
import { generateSample } from '@/lib/sample/generate';
import type { FileKind } from '@/types';
import { COLUMNS, FILE_KIND_LABELS, FILE_KINDS } from './schema';

const fileKinds: readonly FileKind[] = [
  'products', 'amazon_sales', 'amazon_ads', 'amazon_settlement', 'inventory', 'coupang_po',
];

describe('표준 CSV 양식', () => {
  const sample = generateSample();

  it('명세의 종류 순서와 한글 이름을 유지한다', () => {
    expect(FILE_KINDS).toEqual(fileKinds);
    expect(FILE_KIND_LABELS).toEqual({
      products: '상품 마스터',
      amazon_sales: '아마존 판매',
      amazon_ads: '아마존 광고',
      amazon_settlement: '아마존 정산',
      inventory: '재고',
      coupang_po: '쿠팡 발주·입고',
    });
  });

  it.each(fileKinds)('%s의 컬럼 이름은 샘플 레코드의 필드 이름과 같다', (kind) => {
    expect(COLUMNS[kind].map(({ name }) => name).sort()).toEqual(Object.keys(sample[kind][0]).sort());
  });

  it.each([
    ['products', ['sku', 'name']],
    ['amazon_sales', ['date', 'sku', 'units_ordered', 'ordered_product_sales_usd']],
    ['amazon_ads', ['date', 'sku', 'spend_usd', 'sales_usd']],
    ['amazon_settlement', ['settlement_id', 'posted_date', 'amount_type', 'amount_usd']],
    ['inventory', ['snapshot_date', 'sku', 'available', 'inbound']],
    ['coupang_po', ['po_id', 'sku', 'confirmed_qty', 'received_qty', 'expected_date']],
  ] satisfies [FileKind, string[]][])('%s의 필수 컬럼은 명세 순서와 같다', (kind, names) => {
    expect(COLUMNS[kind].filter(({ required }) => required).map(({ name }) => name)).toEqual(names);
  });

  it.each([
    ['products', [
      'sku', 'name', 'unit_cost_krw', 'amazon_landing_cost_krw', 'coupang_inbound_cost_krw',
      'lead_time_days', 'moq', 'amazon_referral_rate', 'amazon_fba_fee_usd', 'coupang_supply_price_krw',
    ]],
    ['amazon_settlement', ['settlement_id', 'posted_date', 'sku', 'amount_type', 'amount_usd']],
    ['coupang_po', ['po_id', 'sku', 'confirmed_qty', 'received_qty', 'expected_date', 'received_date']],
  ] satisfies [FileKind, string[]][])('%s의 선택 컬럼도 명세 위치에 둔다', (kind, names) => {
    expect(COLUMNS[kind].map(({ name }) => name)).toEqual(names);
  });

  it('아마존 정산의 amount_usd만 음수를 허용한다', () => {
    const signedColumns = fileKinds.flatMap((kind) =>
      COLUMNS[kind].filter(({ type }) => type === 'signed_money').map(({ name }) => [kind, name]),
    );
    expect(signedColumns).toEqual([['amazon_settlement', 'amount_usd']]);
  });
});
