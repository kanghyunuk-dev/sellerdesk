import { expect, it } from 'vitest';
import { toKrw } from './fx';

it.each([
  [1_349.15, 1_400, 1_888_810],
  [1_049.15, 1_400, 1_468_810],
  [1_999, 1_400, 2_798_600],
  [1.234, 1_400, 1_728],
  [1.231, 1_400, 1_723],
])('$%s를 환율 %i로 환산하면 %i원이다', (usd, fxKrwPerUsd, expected) => {
  expect(toKrw(usd, fxKrwPerUsd)).toBe(expected);
});

it('0원으로 반올림되는 음수 금액은 양의 0을 반환한다', () => {
  expect(Object.is(toKrw(-0.0002, 1_400), 0)).toBe(true);
});
