import { describe, expect, it } from 'vitest';
import type { AmazonAd, AmazonSale, ImportResult, Product } from '@/types';
import { applyImport, emptyDataset } from './apply';
import { FILE_KINDS } from './schema';

const product: Product = {
  sku: 'SKU-01',
  name: '코팅 시트',
  unit_cost_krw: null,
  amazon_landing_cost_krw: null,
  coupang_inbound_cost_krw: null,
  lead_time_days: null,
  moq: null,
  amazon_referral_rate: null,
  amazon_fba_fee_usd: null,
  coupang_supply_price_krw: null,
};
const saleA: AmazonSale = {
  sku: product.sku, date: '2026-11-29', units_ordered: 2, ordered_product_sales_usd: 19.98,
};
const saleB: AmazonSale = { ...saleA, date: '2026-11-23' };
const oldSale: AmazonSale = { ...saleA, date: '2026-11-16' };
const ad: AmazonAd = { sku: product.sku, date: saleA.date, spend_usd: 3, sales_usd: 10 };

function fileResult(kind: ImportResult['kind'], rows: ImportResult['rows'], fileName = `${kind}.csv`): ImportResult {
  return { kind, rows, file_name: fileName, errors: [], file_error: null };
}

describe('emptyDataset', () => {
  it('호출마다 6종의 빈 배열을 가진 새 객체를 돌려준다', () => {
    const first = emptyDataset();
    const second = emptyDataset();

    expect(first).not.toBe(second);
    for (const kind of FILE_KINDS) {
      expect(first[kind]).not.toBe(second[kind]);
      expect(second[kind]).toEqual([]);
    }
    first.products.push(product);
    expect(second.products).toEqual([]);
  });
});

describe('applyImport', () => {
  it('기존 데이터가 없으면 정상 파일의 종류만 채운다', () => {
    const result = fileResult('products', [product]);
    const dataset = applyImport(null, [result]);

    expect(dataset).toEqual({
      products: [product],
      amazon_sales: [],
      amazon_ads: [],
      amazon_settlement: [],
      inventory: [],
      coupang_po: [],
    });
    expect(dataset.products).not.toBe(result.rows);
  });

  it('기존 데이터와 결과가 모두 없으면 빈 데이터셋을 돌려준다', () => {
    expect(applyImport(null, [])).toEqual(emptyDataset());
  });

  it('같은 종류의 기존 행을 파일 순서대로 이어 붙인 새 행으로 교체한다', () => {
    const base = { ...emptyDataset(), amazon_sales: [oldSale], amazon_ads: [ad] };
    const first = fileResult('amazon_sales', [saleA], 'A.csv');
    const second = fileResult('amazon_sales', [saleB], 'B.csv');

    expect(applyImport(base, [first, second])).toEqual({
      ...base,
      amazon_sales: [saleA, saleB],
    });
  });

  it('파일 오류가 있으면 행이 있어도 무시하고 정상 파일만 반영한다', () => {
    const base = { ...emptyDataset(), amazon_sales: [oldSale], amazon_ads: [ad] };
    const failed = {
      ...fileResult('amazon_ads', [{ ...ad, spend_usd: 5 }]),
      file_error: '올바른 데이터 행이 없습니다',
    };
    const valid = {
      ...fileResult('amazon_sales', [saleA]),
      errors: [{ row: 3, message: 'units_ordered 값이 올바르지 않습니다' }],
    };

    expect(applyImport(base, [failed])).toEqual(base);
    expect(applyImport(base, [failed, valid])).toEqual({ ...base, amazon_sales: [saleA] });
  });

  it('기존 데이터와 가져오기 결과를 바꾸지 않고 새 객체와 배열을 반환한다', () => {
    const base = { ...emptyDataset(), amazon_sales: [oldSale], amazon_ads: [ad] };
    const results: readonly ImportResult[] = [
      fileResult('amazon_sales', [saleA]),
      fileResult('amazon_sales', [saleB]),
    ];
    const baseBefore = structuredClone(base);
    const resultsBefore = structuredClone(results);

    const dataset = applyImport(base, results);

    expect(base).toEqual(baseBefore);
    expect(results).toEqual(resultsBefore);
    expect(dataset).not.toBe(base);
    for (const kind of FILE_KINDS) {
      expect(dataset[kind]).not.toBe(base[kind]);
    }
  });
});
