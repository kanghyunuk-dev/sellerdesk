import { expect, it } from 'vitest';
import { toKrw } from './fx';

it.each([
  [1_349.15, 1_400, 1_888_810],
  [1_049.15, 1_400, 1_468_810],
  [1_999, 1_400, 2_798_600],
  [1.234, 1_400, 1_728],
  [1.231, 1_400, 1_723],
  [-2_817.5, 1, -2_818],
  [1.5, 1, 2],
  [-1.5, 1, -2],
  [2.4, 1, 2],
  [-2.4, 1, -2],
])('$%s를 환율 %i로 환산하면 %i원이다', (usd, fxKrwPerUsd, expected) => {
  expect(toKrw(usd, fxKrwPerUsd)).toBe(expected);
});

it('판매 수수료를 뺀 금액이 38.5원이면 곱셈 오차를 보정해 39원으로 반올림한다', () => {
  const revenueAfterFeesUsd = 4.15 - (4.15 * 0.15 + 3.5);

  expect(toKrw(revenueAfterFeesUsd, 1_400)).toBe(39);
});

it('0원으로 반올림되는 음수 금액은 양의 0을 반환한다', () => {
  expect(Object.is(toKrw(-0.0002, 1_400), 0)).toBe(true);
});
