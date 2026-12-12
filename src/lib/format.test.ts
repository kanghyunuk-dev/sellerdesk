import { describe, expect, it } from 'vitest';
import {
  DASH,
  formatChangeArrow,
  formatChangeRate,
  formatDays,
  formatDecimal1,
  formatInt,
  formatKrw,
  formatManwon,
  formatPercent,
  formatPointChange,
  formatShortDate,
  formatUsd,
  formatWeek,
} from './format';

it('표시할 수 없는 값의 기호는 U+2014다', () => {
  expect(DASH).toBe('—');
});

describe('숫자 표시', () => {
  it.each([
    [formatKrw, 1_234_567, '1,234,567원'],
    [formatKrw, -1_234, '-1,234원'],
    [formatKrw, 1_234.6, '1,235원'],
    [formatKrw, 0, '0원'],
    [formatManwon, 20_000_000, '2,000만'],
    [formatManwon, 24_825_330, '2,483만'],
    [formatManwon, -5_000_000, '-500만'],
    [formatManwon, -15_000, '-2만'],
    [formatManwon, -1_000, '0'],
    [formatManwon, 0, '0'],
    [formatUsd, 1_234.5, '$1,234.50'],
    [formatUsd, -12.3, '-$12.30'],
    [formatPercent, 0.3104, '31.0%'],
    [formatPercent, 0.5, '50.0%'],
    [formatPercent, 0, '0.0%'],
    [formatPercent, -0.0003, '0.0%'],
    [formatPercent, -0.0004, '0.0%'],
    [formatPercent, -0.0006, '-0.1%'],
    [formatPercent, -0.05, '-5.0%'],
    [formatDays, 0, '0일'],
    [formatDays, 0.01, '1일 미만'],
    [formatDays, 0.5, '1일 미만'],
    [formatDays, 1, '1일'],
    [formatDays, 1.9, '1일'],
    [formatDays, 50, '50일'],
    [formatDays, 24.6, '24일'],
    [formatDays, 53.57, '53일'],
    [formatDays, 1_234.9, '1,234일'],
    [formatInt, 1_234, '1,234'],
    [formatDecimal1, 3.214, '3.2'],
    [formatDecimal1, 1_234.56, '1,234.6'],
    [formatChangeRate, 0.123, '+12.3%'],
    [formatChangeRate, -0.045, '−4.5%'],
    [formatChangeRate, 0, '+0.0%'],
    [formatChangeRate, -0.0004, '+0.0%'],
    [formatChangeRate, 0.0004, '+0.0%'],
    [formatChangeRate, -0.0006, '−0.1%'],
    [formatPointChange, 0.012, '+1.2%p'],
    [formatPointChange, -0.012, '−1.2%p'],
    [formatPointChange, -0.0001, '+0.0%p'],
  ])('%s에 %s를 넣으면 %s를 표시한다', (format, value, expected) => {
    expect(format(value)).toBe(expected);
  });

  describe.each([
    formatKrw,
    formatManwon,
    formatUsd,
    formatPercent,
    formatDays,
    formatInt,
    formatDecimal1,
    formatChangeRate,
    formatPointChange,
  ].map((format) => [format.name, format] as const))('%s', (_, format) => {
    it.each([null, undefined, NaN, Infinity, -Infinity])('%s는 —로 표시한다', (value) => {
      expect(format(value)).toBe(DASH);
    });
  });
});

describe('증감 화살표 표시', () => {
  it.each([
    [0.123, undefined, { text: '▲ 12.3%', tone: 'positive', direction: 'increase', magnitude: '12.3%' }],
    [-0.045, undefined, { text: '▼ 4.5%', tone: 'negative', direction: 'decrease', magnitude: '4.5%' }],
    [0.42, { invert: true }, { text: '▲ 42.0%', tone: 'negative', direction: 'increase', magnitude: '42.0%' }],
    [-0.1, { invert: true }, { text: '▼ 10.0%', tone: 'positive', direction: 'decrease', magnitude: '10.0%' }],
    [0.0004, undefined, { text: '0.0%', tone: 'neutral', direction: null, magnitude: '0.0%' }],
    [-0.0004, undefined, { text: '0.0%', tone: 'neutral', direction: null, magnitude: '0.0%' }],
    [0, { invert: true }, { text: '0.0%', tone: 'neutral', direction: null, magnitude: '0.0%' }],
    [0.009, { points: true }, { text: '▲ 0.9%p', tone: 'positive', direction: 'increase', magnitude: '0.9%p' }],
    [-0.0004, { points: true }, { text: '0.0%p', tone: 'neutral', direction: null, magnitude: '0.0%p' }],
  ] as const)('증감 %s와 옵션 %j에 맞는 표시를 반환한다', (change, options, expected) => {
    expect(formatChangeArrow(change, options)).toEqual(expected);
  });

  it.each([null, undefined, NaN, Infinity, -Infinity])('%s는 null을 반환한다', (change) => {
    expect(formatChangeArrow(change)).toEqual(null);
  });
});

describe('날짜와 주간 범위 표시', () => {
  it.each([
    ['2026-11-23', '11/23'],
    ['2026-01-05', '1/5'],
  ])('%s를 %s로 표시한다', (date, expected) => {
    expect(formatShortDate(date)).toBe(expected);
  });

  it.each(['', '2026-11', '2026-02-30'])('잘못된 날짜 %j는 —로 표시한다', (date) => {
    expect(formatShortDate(date)).toBe(DASH);
  });

  it('주간 범위의 시작일과 종료일을 표시한다', () => {
    expect(formatWeek({ start: '2026-11-23', end: '2026-11-29' })).toBe('11/23~11/29');
  });

  it.each([
    { start: '2026-11', end: '2026-11-29' },
    { start: '2026-11-23', end: '2026-11-31' },
  ])('주간 범위의 시작일이나 종료일이 잘못되면 —로 표시한다', (range) => {
    expect(formatWeek(range)).toBe(DASH);
  });

  it.each([null, undefined])('날짜와 주간 범위의 %s는 —로 표시한다', (value) => {
    expect(formatShortDate(value)).toBe(DASH);
    expect(formatWeek(value)).toBe(DASH);
  });

  it.each([NaN, Infinity, -Infinity])('날짜와 주간 범위에 숫자 %s가 들어오면 —로 표시한다', (value) => {
    expect(Reflect.apply(formatShortDate, undefined, [value])).toBe(DASH);
    expect(Reflect.apply(formatWeek, undefined, [value])).toBe(DASH);
  });
});
