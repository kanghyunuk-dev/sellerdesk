import { describe, expect, it } from 'vitest';
import type { ValueType } from './schema';
import { parseCell } from './values';

const valueTypes: ValueType[] = ['text', 'int', 'money', 'signed_money', 'rate', 'date', 'amount_type'];

describe('parseCell', () => {
  it.each(valueTypes)('%s의 빈 값과 공백은 null로 읽는다', (type) => {
    expect(parseCell(type, '')).toEqual({ ok: true, value: null });
    expect(parseCell(type, '   ')).toEqual({ ok: true, value: null });
  });

  it.each([
    ['text', '  A-01 ', 'A-01'],
    ['text', '007', '007'],
    ['int', '1,234', 1234],
    ['int', '1,234,567', 1234567],
    ['int', '1234', 1234],
    ['int', ' 12 ', 12],
    ['int', '0', 0],
    ['int', '9007199254740991', 9007199254740991],
    ['money', '$1,234.56', 1234.56],
    ['money', '₩1,200,000', 1200000],
    ['money', '₩12,000', 12000],
    ['money', '12,000원', 12000],
    ['money', '1 234', 1234],
    ['money', '0', 0],
    ['signed_money', '-12.5', -12.5],
    ['signed_money', '-1,234.5', -1234.5],
    ['signed_money', '-$3.00', -3],
    ['signed_money', '$-3.00', -3],
    ['signed_money', '$1,234.56', 1234.56],
    ['rate', '15%', 0.15],
    ['rate', '15 %', 0.15],
    ['rate', '0.15', 0.15],
    ['rate', '0', 0],
    ['rate', '0.999', 0.999],
    ['date', '2026-11-29', '2026-11-29'],
    ['date', '2026/11/29', '2026-11-29'],
    ['date', '2026/1/5', '2026-01-05'],
    ['date', '2026-1-5', '2026-01-05'],
    ['date', '2028-02-29', '2028-02-29'],
    ['amount_type', 'sales', 'sales'],
    ['amount_type', ' Refund ', 'refund'],
    ['amount_type', 'REFERRAL_FEE', 'referral_fee'],
    ['amount_type', 'fba_fee', 'fba_fee'],
    ['amount_type', 'other', 'other'],
  ] satisfies [ValueType, string, string | number][])('%s의 %j를 %j로 읽는다', (type, raw, value) => {
    expect(parseCell(type, raw)).toEqual({ ok: true, value });
  });

  it('정산 금액의 -0을 0으로 읽는다', () => {
    const result = parseCell('signed_money', '-0');
    expect(result.ok && Object.is(result.value, 0)).toBe(true);
  });

  it.each(['9007199254740992', '99999999999999999999'])('안전한 정수 범위를 벗어난 %s는 오류로 돌려준다', (raw) => {
    expect(parseCell('int', raw)).toEqual({ ok: false });
  });

  it.each([
    ['int', '12,5'],
    ['int', '1,2,3'],
    ['int', '1234,567'],
    ['int', ',123'],
    ['int', '123,'],
    ['int', '9,007,199,254,740,992'],
    ['money', '12,5'],
    ['money', '1.234,56'],
    ['money', '1,23.4'],
    ['signed_money', '-12,5'],
  ] satisfies [ValueType, string][])('%s의 잘못된 쉼표 또는 범위를 벗어난 값 %j는 오류로 돌려준다', (type, raw) => {
    expect(parseCell(type, raw)).toEqual({ ok: false });
  });

  it.each([
    ['int', ['-1', '1.5', 'abc', '1e3', '+3', '9'.repeat(309)]],
    ['money', ['-5', '$', '1.2.3', 'abc', '1e3', '9'.repeat(309)]],
    ['signed_money', ['--1', '$', '-1e3']],
    ['rate', ['1', '15', '100%', '-0.1', '%', 'abc%']],
    ['date', ['2026-02-30', '2026-13-01', '26-11-29', '2026.11.29', '2026-11/29', '2026-11-29 00:00']],
    ['amount_type', ['fee']],
  ] satisfies [ValueType, string[]][])('%s의 잘못된 값은 오류로 돌려준다', (type, inputs) => {
    for (const raw of inputs) {
      expect(parseCell(type, raw), raw).toEqual({ ok: false });
    }
  });
});
