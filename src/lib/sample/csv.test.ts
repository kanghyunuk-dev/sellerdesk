import { describe, expect, it } from 'vitest';
import { FILE_ERRORS, importFile } from '@/lib/import/read';
import { FILE_KINDS } from '@/lib/import/schema';
import type { Product } from '@/types';
import { templateCsv, toCsv } from './csv';
import { generateSample } from './generate';

const encoder = new TextEncoder();
const productsHeader = 'sku,name,unit_cost_krw,amazon_landing_cost_krw,coupang_inbound_cost_krw,'
  + 'lead_time_days,moq,amazon_referral_rate,amazon_fba_fee_usd,coupang_supply_price_krw';
const product: Product = {
  sku: '007',
  name: '코팅, "A"',
  unit_cost_krw: 4500,
  amazon_landing_cost_krw: null,
  coupang_inbound_cost_krw: null,
  lead_time_days: null,
  moq: null,
  amazon_referral_rate: null,
  amazon_fba_fee_usd: null,
  coupang_supply_price_krw: null,
};

describe('templateCsv', () => {
  it('아마존 판매 헤더 앞에 BOM을 붙이고 CRLF로 끝낸다', () => {
    expect(templateCsv('amazon_sales')).toBe('\uFEFFdate,sku,units_ordered,ordered_product_sales_usd\r\n');
  });

  it('상품 마스터의 필수·선택 컬럼을 양식 순서로 쓴다', () => {
    expect(templateCsv('products')).toBe(`\uFEFF${productsHeader}\r\n`);
  });

  it.each(FILE_KINDS)('%s 빈 양식은 종류를 인식하고 데이터 행 없음 오류를 반환한다', (kind) => {
    const result = importFile({ name: `${kind}.csv`, bytes: encoder.encode(templateCsv(kind)) });
    expect(result).toMatchObject({ kind, rows: [], errors: [], file_error: FILE_ERRORS.noRows });
  });
});

describe('toCsv', () => {
  const sample = generateSample();

  it('상품명의 쉼표와 쌍따옴표를 이스케이프하고 null은 빈 칸으로 쓴다', () => {
    expect(toCsv('products', [product])).toBe(`\uFEFF${productsHeader}\r\n007,"코팅, ""A""",4500,,,,,,,\r\n`);
  });

  it.each(['\n', '\r\n', '\r'])('상품명의 줄바꿈 %j를 쌍따옴표 안에 그대로 쓴다', (newline) => {
    const row = { ...product, name: `코팅${newline}시트` };
    expect(toCsv('products', [row])).toBe(`\uFEFF${productsHeader}\r\n007,"코팅${newline}시트",4500,,,,,,,\r\n`);
  });

  it('정산의 음수 금액을 반올림하거나 고정 소수점으로 바꾸지 않는다', () => {
    const rows = [{ settlement_id: 'ST-01', posted_date: '2026-11-06', sku: null, amount_type: 'refund', amount_usd: -12.5 }] as const;

    expect(toCsv('amazon_settlement', rows)).toBe(
      '\uFEFFsettlement_id,posted_date,sku,amount_type,amount_usd\r\nST-01,2026-11-06,,refund,-12.5\r\n',
    );
  });

  it.each(FILE_KINDS)('%s 샘플을 내보낸 뒤 가져오면 원래 행과 일치한다', (kind) => {
    const bytes = encoder.encode(toCsv(kind, sample[kind]));
    const result = importFile({ name: `${kind}.csv`, bytes });

    expect(result.kind).toBe(kind);
    expect(result.errors).toEqual([]);
    expect(result.file_error).toBeNull();
    expect(result.rows).toEqual(sample[kind]);
  });
});
