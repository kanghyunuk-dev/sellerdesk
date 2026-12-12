import { describe, expect, it, vi } from 'vitest';
import Papa from 'papaparse';
import { toCsv } from '@/lib/sample/csv';
import { generateSample } from '@/lib/sample/generate';
import type { ImportResult, Product } from '@/types';
import { FILE_ERRORS, importFile, MAX_FILE_BYTES, unmatchedQuoteError } from './read';
import { FILE_KINDS } from './schema';

const encoder = new TextEncoder();
const salesHeader = 'date,sku,units_ordered,ordered_product_sales_usd';
const salesLine = '2026/11/5,007,2,$19.98';
const secondSalesLine = '2026-11-06,A-01,"1,200","$1,234.56"';
const salesCsv = [salesHeader, salesLine, secondSalesLine].join('\n');
const salesResult = {
  file_name: '판매 자료.csv',
  kind: 'amazon_sales',
  rows: [
    { date: '2026-11-05', sku: '007', units_ordered: 2, ordered_product_sales_usd: 19.98 },
    { date: '2026-11-06', sku: 'A-01', units_ordered: 1200, ordered_product_sales_usd: 1234.56 },
  ],
  errors: [],
  file_error: null,
} satisfies ImportResult;

const product: Product = {
  sku: '007',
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

function read(csv: string, name = salesResult.file_name): ImportResult {
  return importFile({ name, bytes: encoder.encode(csv) });
}

function fileFailure(file_error: string, file_name = salesResult.file_name): ImportResult {
  return { file_name, kind: null, rows: [], errors: [], file_error };
}

it('브라우저가 파일을 읽지 못하면 다시 올리도록 안내한다', () => {
  expect(FILE_ERRORS.readFailed).toBe('파일을 읽지 못했습니다. 다시 올려 주세요');
});

describe('importFile', () => {
  const sample = generateSample();

  it('아마존 판매 2행을 변환하고 원본 파일명을 유지한다', () => {
    expect(read(salesCsv)).toEqual(salesResult);
  });

  it.each(FILE_KINDS)('%s에서 SKU는 공백을 지운 뒤 100자까지 반영한다', (kind) => {
    const sku = '가'.repeat(100);
    const row = sample[kind][0];
    const csv = toCsv(kind, [{ ...row, sku: ` ${sku} ` }, { ...row, sku: `${sku}나` }]);

    expect(read(csv)).toEqual({
      ...salesResult,
      kind,
      rows: [{ ...row, sku }],
      errors: [{ row: 3, message: 'sku 값이 올바르지 않습니다' }],
    });
  });

  it('길이가 초과된 SKU와 다른 값 오류를 양식 순서로 모은다', () => {
    const csv = `units_ordered,sku,date,ordered_product_sales_usd\nabc,${'A'.repeat(101)},2026-02-30,12`;

    expect(read(csv)).toEqual({
      ...salesResult,
      rows: [],
      errors: [{ row: 2, message: 'date, sku, units_ordered 값이 올바르지 않습니다' }],
      file_error: '올바른 데이터 행이 없습니다',
    });
  });

  it('아마존 판매 파일은 같은 SKU의 행을 모두 반영한다', () => {
    expect(read(`${salesHeader}\n${salesLine}\n2026-11-06,007,1,9.99`)).toEqual({
      ...salesResult,
      rows: [
        salesResult.rows[0],
        { date: '2026-11-06', sku: '007', units_ordered: 1, ordered_product_sales_usd: 9.99 },
      ],
    });
  });

  it('UTF-8 BOM이 붙은 파일을 읽는다', () => {
    const csvBytes = encoder.encode(salesCsv);
    const bytes = new Uint8Array(csvBytes.length + 3);
    bytes.set([0xef, 0xbb, 0xbf]);
    bytes.set(csvBytes, 3);
    expect(importFile({ name: salesResult.file_name, bytes })).toEqual(salesResult);
  });

  it.each([['없음', ''], ['있음', '\uFEFF']])('UTF-8 한글 상품명을 읽는다 (BOM %s)', (_label, bom) => {
    expect(read(`${bom}sku,name\n007,상품`)).toEqual({
      ...salesResult,
      kind: 'products',
      rows: [{ ...product, name: '상품' }],
    });
  });

  it('EUC-KR 상품 마스터의 한글 상품명을 읽는다', () => {
    const bytes = new Uint8Array([...encoder.encode('sku,name\r\n007,'), 0xbb, 0xf3, 0xc7, 0xb0]);
    expect(importFile({ name: salesResult.file_name, bytes })).toEqual({
      ...salesResult,
      kind: 'products',
      rows: [{ ...product, name: '상품' }],
    });
  });

  it('UTF-8 상품 마스터에서 잘못된 바이트만 대체 문자로 읽는다', () => {
    const nameBytes = [0xec, 0x83, 0x81, 0xed, 0x92, 0x88];
    const bytes = new Uint8Array([
      ...encoder.encode('sku,name\r\n007,'), ...nameBytes,
      ...encoder.encode('\r\n008,'), ...nameBytes, 0xff,
    ]);

    expect(importFile({ name: salesResult.file_name, bytes })).toEqual({
      ...salesResult,
      kind: 'products',
      rows: [
        { ...product, name: '상품' },
        { ...product, sku: '008', name: '상품�' },
      ],
    });
  });

  it('헤더의 공백과 대문자를 정리하고 없는 선택 컬럼을 null로 읽는다', () => {
    expect(read(' SKU , Name \n007,코팅 시트', '상품.csv')).toEqual({
      file_name: '상품.csv',
      kind: 'products',
      rows: [product],
      errors: [],
      file_error: null,
    });
  });

  it('상품 마스터에서 같은 SKU가 다시 나오면 첫 행과 다른 SKU의 행을 반영한다', () => {
    expect(read('sku,name\n007,코팅 시트\n008,라벨 스티커\n007,다른 상품명')).toEqual({
      ...salesResult,
      kind: 'products',
      rows: [product, { ...product, sku: '008', name: '라벨 스티커' }],
      errors: [{ row: 4, message: 'sku 값이 2행과 겹칩니다' }],
    });
  });

  it('같은 SKU가 세 번 나오면 뒤의 두 행 모두 첫 행 번호를 가리킨다', () => {
    expect(read('sku,name\n__proto__,코팅 시트\n__proto__,다른 상품명\n__proto__,세 번째 상품명')).toEqual({
      ...salesResult,
      kind: 'products',
      rows: [{ ...product, sku: '__proto__' }],
      errors: [
        { row: 3, message: 'sku 값이 2행과 겹칩니다' },
        { row: 4, message: 'sku 값이 2행과 겹칩니다' },
      ],
    });
  });

  it('SKU 앞뒤 공백을 지운 값으로 중복을 판정하고 대소문자를 구분한다', () => {
    expect(read('sku,name\n A-1 ,코팅 시트\nA-1,다른 상품명\na-1,라벨 스티커')).toEqual({
      ...salesResult,
      kind: 'products',
      rows: [
        { ...product, sku: 'A-1' },
        { ...product, sku: 'a-1', name: '라벨 스티커' },
      ],
      errors: [{ row: 3, message: 'sku 값이 2행과 겹칩니다' }],
    });
  });

  it('같은 SKU라도 유효하지 않은 행에는 값 오류만 기록한다', () => {
    const csv = 'sku,name,amazon_referral_rate\n007,오류,abc\n007,코팅 시트,15%\n007,오류,abc';
    expect(read(csv)).toEqual({
      ...salesResult,
      kind: 'products',
      rows: [{ ...product, amazon_referral_rate: 0.15 }],
      errors: [
        { row: 2, message: 'amazon_referral_rate 값이 올바르지 않습니다' },
        { row: 4, message: 'amazon_referral_rate 값이 올바르지 않습니다' },
      ],
    });
  });

  it('빈 줄을 포함해 SKU가 처음 나온 행과 겹친 행의 번호를 기록한다', () => {
    expect(read('sku,name\r\n\r\n007,코팅 시트\r\n\r\n007,다른 상품명')).toEqual({
      ...salesResult,
      kind: 'products',
      rows: [product],
      errors: [{ row: 5, message: 'sku 값이 3행과 겹칩니다' }],
    });
  });

  it('순서가 바뀐 열을 이름으로 읽고 양식에 없는 열은 무시한다', () => {
    expect(read('memo,name,unit_cost_krw,sku\n확인,코팅 시트,"₩4,500",007')).toEqual({
      ...salesResult,
      kind: 'products',
      rows: [{ ...product, unit_cost_krw: 4500 }],
    });
  });

  it('대문자 확장자도 읽는다', () => {
    expect(read(salesCsv, '판매.CSV')).toEqual({ ...salesResult, file_name: '판매.CSV' });
  });

  it.each(['판매.xlsx', '판매.txt'])('%s는 확장자 오류를 돌려준다', (name) => {
    expect(read(salesCsv, name)).toEqual(fileFailure("엑셀 파일은 'CSV UTF-8'로 저장해 올려 주세요", name));
  });

  it('10MB를 넘는 CSV는 크기 오류를 돌려주며 확장자를 먼저 확인한다', () => {
    expect(MAX_FILE_BYTES).toBe(10 * 1024 * 1024);
    const bytes = new Uint8Array(MAX_FILE_BYTES + 1);
    expect(importFile({ name: salesResult.file_name, bytes }))
      .toEqual(fileFailure('파일이 너무 큽니다(최대 10MB)'));
    expect(importFile({ name: '판매.xlsx', bytes }))
      .toEqual(fileFailure(FILE_ERRORS.notCsv, '판매.xlsx'));
  });

  it('정확히 10MB인 CSV를 읽는다', () => {
    const bytes = new Uint8Array(MAX_FILE_BYTES).fill(0x20);
    bytes.set(encoder.encode(`${salesCsv}\n`));
    expect(importFile({ name: salesResult.file_name, bytes })).toEqual(salesResult);
  });

  it.each([';', '\t'])('헤더 구분자가 %j인 파일은 CSV 저장 방법을 안내한다', (delimiter) => {
    expect(read(salesHeader.split(',').join(delimiter)))
      .toEqual(fileFailure("엑셀 파일은 'CSV UTF-8'로 저장해 올려 주세요"));
  });

  it.each(['a,b,c', '', ' , , ', '__proto__,constructor'])('헤더 %j의 종류를 판별할 수 없다', (header) => {
    expect(read(header)).toEqual(fileFailure('빈 양식과 열 이름을 맞춰 주세요'));
  });

  it('닫히지 않은 따옴표가 있으면 정상 판매 행도 반영하지 않는다', () => {
    const csv = [
      salesHeader,
      salesLine,
      '2026-11-02,"SKU-01,5,10.00',
      '2026-11-03,SKU-02,4,8.00',
      '2026-11-04,SKU-03,3,6.00',
    ].join('\n');

    expect(read(csv)).toEqual({
      ...salesResult,
      rows: [],
      file_error: '3행에 짝이 맞지 않는 따옴표(")가 있습니다. 그 행의 따옴표를 지우거나 짝을 맞춘 뒤 다시 올려 주세요',
    });
  });

  it('따옴표 오류의 행 번호에 빈 줄을 포함한다', () => {
    expect(read([salesHeader, salesLine, '', '2026-11-02,"SKU-01,5,10.00'].join('\n'))).toEqual({
      ...salesResult,
      rows: [],
      file_error: '4행에 짝이 맞지 않는 따옴표(")가 있습니다. 그 행의 따옴표를 지우거나 짝을 맞춘 뒤 다시 올려 주세요',
    });
  });

  it('닫는 따옴표 바로 뒤에 글자가 붙으면 상품 마스터 파일 오류를 돌려준다', () => {
    expect(read('sku,name\n007,"a"b')).toEqual({
      ...salesResult,
      kind: 'products',
      rows: [],
      file_error: '2행에 짝이 맞지 않는 따옴표(")가 있습니다. 그 행의 따옴표를 지우거나 짝을 맞춘 뒤 다시 올려 주세요',
    });
  });

  it('헤더의 따옴표 오류를 종류 판별 실패보다 먼저 안내한다', () => {
    expect(read('sku,"name\n007,x')).toEqual(fileFailure(
      '1행에 짝이 맞지 않는 따옴표(")가 있습니다. 그 행의 따옴표를 지우거나 짝을 맞춘 뒤 다시 올려 주세요',
    ));
  });

  it('따옴표로 감싸지 않은 셀 안의 따옴표는 상품명에 남긴다', () => {
    expect(read('sku,name\n007,a"b')).toEqual({
      ...salesResult,
      kind: 'products',
      rows: [{ ...product, name: 'a"b' }],
    });
  });

  it.each(['', '\n\n  \n ,  , \n'])('헤더 뒤에 데이터 행이 없으면 파일 오류를 돌려준다', (suffix) => {
    expect(read(salesHeader + suffix)).toEqual({
      ...salesResult,
      rows: [],
      file_error: '데이터 행이 없습니다',
    });
  });

  it('정상 행을 읽고 오류 행에는 해당 레코드 번호와 컬럼명을 기록한다', () => {
    expect(read(`${salesHeader}\n${salesLine}\n2026-11-06,A-01,abc,12`)).toEqual({
      ...salesResult,
      rows: [salesResult.rows[0]],
      errors: [{ row: 3, message: 'units_ordered 값이 올바르지 않습니다' }],
    });
  });

  it('공백만 있는 빈 레코드도 행 번호에 포함한다', () => {
    expect(read(`${salesHeader}\n  \n2026-11-06,A-01,abc,12`)).toEqual({
      ...salesResult,
      rows: [],
      errors: [{ row: 3, message: 'units_ordered 값이 올바르지 않습니다' }],
      file_error: '올바른 데이터 행이 없습니다',
    });
  });

  it.each(['\n', '\r\n'])('인용된 상품명의 쉼표와 %j 줄바꿈을 같은 레코드에 둔다', (newline) => {
    const name = `코팅, 시트${newline}20매`;
    expect(read(['sku,name', `007,"${name}"`, ',오류'].join(newline))).toEqual({
      ...salesResult,
      kind: 'products',
      rows: [{ ...product, name }],
      errors: [{ row: 3, message: 'sku 값이 올바르지 않습니다' }],
    });
  });

  it('한 행의 오류 컬럼을 CSV 열 순서와 관계없이 양식 순서로 모은다', () => {
    expect(read('units_ordered,sku,date,ordered_product_sales_usd\nabc,A-01,2026-02-30,12')).toEqual({
      ...salesResult,
      rows: [],
      errors: [{ row: 2, message: 'date, units_ordered 값이 올바르지 않습니다' }],
      file_error: '올바른 데이터 행이 없습니다',
    });
  });

  it('필수 값이 비거나 짧은 행에서 빠지면 오류로 기록하고 빈 선택 값은 null로 읽는다', () => {
    expect(read('sku,name,unit_cost_krw\n007,코팅 시트,\n008,,1000\n009\n010,라벨 스티커')).toEqual({
      ...salesResult,
      kind: 'products',
      rows: [product, { ...product, sku: '010', name: '라벨 스티커' }],
      errors: [
        { row: 3, message: 'name 값이 올바르지 않습니다' },
        { row: 4, message: 'name 값이 올바르지 않습니다' },
      ],
    });
  });

  it('모든 행이 틀리면 행별 오류와 파일 오류를 함께 돌려준다', () => {
    expect(read(`${salesHeader}\n2026-11-06,A-01,abc,12\n2026-11-07,A-02,1,-12.5`)).toEqual({
      ...salesResult,
      rows: [],
      errors: [
        { row: 2, message: 'units_ordered 값이 올바르지 않습니다' },
        { row: 3, message: 'ordered_product_sales_usd 값이 올바르지 않습니다' },
      ],
      file_error: '올바른 데이터 행이 없습니다',
    });
  });

  it.each([
    [`sku,name,${salesHeader.replace('date,sku', 'date')}`, '007,코팅 시트,2026/11/5,2,$19.98'],
    [`${salesHeader},spend_usd,sales_usd`, `${salesLine},1,5`],
  ])('헤더 %j에 여러 양식이 맞으면 필수 컬럼 개수와 양식 순서로 고른다', (header, line) => {
    expect(read(`${header}\n${line}`)).toEqual({ ...salesResult, rows: [salesResult.rows[0]] });
  });

  it('정산 음수 금액을 읽고 빈 SKU를 null로 둔다', () => {
    expect(read('settlement_id,posted_date,sku,amount_type,amount_usd\n001,2026-11-06,,refund,-12.5'))
      .toEqual({
        ...salesResult,
        kind: 'amazon_settlement',
        rows: [{ settlement_id: '001', posted_date: '2026-11-06', sku: null, amount_type: 'refund', amount_usd: -12.5 }],
      });
  });

  it('정산의 공백만 있는 SKU를 null로 읽는다', () => {
    const csv = 'settlement_id,posted_date,sku,amount_type,amount_usd\n001,2026-11-06,   ,refund,-12.5';

    expect(read(csv)).toEqual(read(csv.replace('   ', '')));
  });

  it('CRLF로 구분한 아마존 판매 파일을 읽는다', () => {
    expect(read(salesCsv.replaceAll('\n', '\r\n'))).toEqual(salesResult);
  });

  it('중복 헤더는 정규화한 이름이 처음 나오는 열을 쓴다', () => {
    expect(read(' SKU ,sku,name\n007,다른 코드,코팅 시트')).toEqual({
      ...salesResult,
      kind: 'products',
      rows: [product],
    });
  });

  it('무작위 바이트에 CSV 확장자가 붙어도 파일 오류를 돌려준다', () => {
    const bytes = new Uint8Array([0xff, 0xff, 0xff]);
    expect(importFile({ name: salesResult.file_name, bytes }))
      .toEqual(fileFailure(FILE_ERRORS.unknownKind));
  });

  it('UTF-8과 EUC-KR 엄격 읽기가 모두 실패해 필수 열 이름에 대체 문자가 들어가면 파일 오류를 돌려준다', () => {
    const bytes = new Uint8Array([...encoder.encode('sku,na'), 0xff, ...encoder.encode('me\n007,item')]);
    expect(importFile({ name: salesResult.file_name, bytes }))
      .toEqual(fileFailure('빈 양식과 열 이름을 맞춰 주세요'));
  });

  it('파서에서 예상하지 못한 예외가 나면 파일 오류를 돌려준다', () => {
    const parser = vi.spyOn(Papa, 'parse').mockImplementationOnce(() => {
      throw new Error('parse failed');
    });
    try {
      expect(read(salesCsv)).toEqual(fileFailure(FILE_ERRORS.notCsv));
    } finally {
      parser.mockRestore();
    }
  });
});

describe('unmatchedQuoteError', () => {
  it('행 번호를 알 수 없으면 따옴표 오류 문구에서 행 번호를 생략한다', () => {
    expect(unmatchedQuoteError(null)).toBe(
      '짝이 맞지 않는 따옴표(")가 있습니다. 따옴표를 지우거나 짝을 맞춘 뒤 다시 올려 주세요',
    );
  });
});
