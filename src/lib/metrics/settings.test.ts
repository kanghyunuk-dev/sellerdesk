import { describe, expect, it } from 'vitest';
import type { Settings } from '@/types';
import { DEFAULT_SETTINGS, SETTING_LIMITS, validateSettings } from './settings';

it('데이터 명세의 기본 설정값을 제공한다', () => {
  expect(DEFAULT_SETTINGS).toEqual({
    fx_krw_per_usd: 1_400,
    safety_days: 14,
    target_days: 60,
  });
});

it('설정 필드별 범위와 정수 조건을 제공한다', () => {
  expect(SETTING_LIMITS).toEqual({
    fx_krw_per_usd: { min: 500, max: 3_000, integer: false },
    safety_days: { min: 0, max: 90, integer: true },
    target_days: { min: 7, max: 180, integer: true },
  });
});

describe('validateSettings', () => {
  const fxError = '500~3,000 사이의 숫자를 입력해 주세요';
  const safetyDaysError = '0~90 사이의 정수를 입력해 주세요';
  const targetDaysError = '7~180 사이의 정수를 입력해 주세요';

  it('기본값을 허용한다', () => {
    expect(validateSettings(DEFAULT_SETTINGS)).toBeNull();
  });

  it.each([500, 3_000, 1_385.5])('유효한 환율을 허용한다 (%s)', (fx) => {
    expect(validateSettings({ ...DEFAULT_SETTINGS, fx_krw_per_usd: fx })).toBeNull();
  });

  it.each([499.9, 3_001, NaN, Infinity])('환율 %s의 오류 사유를 반환한다', (fx) => {
    expect(validateSettings({ ...DEFAULT_SETTINGS, fx_krw_per_usd: fx })).toBe(fxError);
  });

  it.each([0, 90])('안전재고 %s일을 허용한다', (days) => {
    expect(validateSettings({ ...DEFAULT_SETTINGS, safety_days: days })).toBeNull();
  });

  it.each([-1, 91, 14.5])('안전재고 %s일의 오류 사유를 반환한다', (days) => {
    expect(validateSettings({ ...DEFAULT_SETTINGS, safety_days: days })).toBe(safetyDaysError);
  });

  it.each([7, 180])('목표 보유일 %s일을 허용한다', (days) => {
    expect(validateSettings({ ...DEFAULT_SETTINGS, target_days: days })).toBeNull();
  });

  it.each([6, 181, 60.5])('목표 보유일 %s일의 오류 사유를 반환한다', (days) => {
    expect(validateSettings({ ...DEFAULT_SETTINGS, target_days: days })).toBe(targetDaysError);
  });

  it('환율, 안전재고, 목표 보유일 순서로 첫 오류 사유를 반환한다', () => {
    expect(validateSettings({ fx_krw_per_usd: 100, safety_days: -1, target_days: 6 })).toBe(fxError);
    expect(validateSettings({ ...DEFAULT_SETTINGS, safety_days: -1, target_days: 6 })).toBe(safetyDaysError);
  });

  it('숫자로 변환할 수 있는 문자열도 거부한다', () => {
    const settings = { ...DEFAULT_SETTINGS, fx_krw_per_usd: '1400' } as unknown as Settings;

    expect(validateSettings(settings)).toBe(fxError);
  });
});
