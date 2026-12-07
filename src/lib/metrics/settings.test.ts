import { expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from './settings';

it('데이터 명세의 기본 설정값을 제공한다', () => {
  expect(DEFAULT_SETTINGS).toEqual({
    fx_krw_per_usd: 1_400,
    safety_days: 14,
    target_days: 60,
  });
});
