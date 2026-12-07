import { describe, expect, it } from 'vitest';
import {
  addDays,
  compareDates,
  dayOfWeek,
  diffDays,
  inRange,
  isValidDate,
  lastCompleteWeek,
  previousWeek,
} from './period';

describe('compareDates', () => {
  it.each([
    ['2026-11-29', '2026-11-29', 0],
    ['2026-11-25', '2026-11-29', -1],
    ['2026-11-29', '2026-11-25', 1],
    ['2026-01-31', '2026-02-01', -1],
    ['2027-01-01', '2026-12-31', 1],
  ])('%s와 %s의 비교 결과 부호는 %i이다', (a, b, expected) => {
    expect(Math.sign(compareDates(a, b))).toBe(expected);
  });
});

describe('isValidDate', () => {
  it.each([
    ['2026-02-29', false],
    ['2028-02-29', true],
    ['2026-13-01', false],
    ['2026/11/29', false],
    ['2026-1-5', false],
    ['2026-11-29\n', false],
    ['0004-02-29', true],
    ['1900-02-29', false],
    ['2000-02-29', true],
  ])('%j 날짜의 유효성은 %s이다', (date, expected) => {
    expect(isValidDate(date)).toBe(expected);
  });
});

describe('addDays', () => {
  it.each([
    ['2026-01-31', 1, '2026-02-01'],
    ['2026-12-31', 1, '2027-01-01'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2026-03-01', -1, '2026-02-28'],
    ['0099-12-31', 1, '0100-01-01'],
  ])('%s에서 %i일을 이동하면 %s이다', (date, days, expected) => {
    expect(addDays(date, days)).toBe(expected);
  });
});

describe('diffDays', () => {
  it.each([
    ['2026-11-29', '2026-11-25', 4],
    ['2027-01-01', '2026-12-31', 1],
    ['2026-11-25', '2026-11-29', -4],
  ])('%s에서 %s를 빼면 %i일이다', (a, b, expected) => {
    expect(diffDays(a, b)).toBe(expected);
  });
});

describe('dayOfWeek', () => {
  it.each([
    ['2026-11-29', 0],
    ['2026-11-23', 1],
  ])('%s의 요일 번호는 %i이다', (date, expected) => {
    expect(dayOfWeek(date)).toBe(expected);
  });
});

describe('완성 주', () => {
  const week = { start: '2026-11-23', end: '2026-11-29' };

  it.each(['2026-11-29', '2026-11-30', '2026-12-05'])(
    '%s 기준의 직전 완성 주를 구한다',
    (baseDate) => {
      expect(lastCompleteWeek(baseDate)).toEqual(week);
    },
  );

  it('주 시작일과 종료일을 각각 7일 앞당긴다', () => {
    expect(previousWeek(week)).toEqual({ start: '2026-11-16', end: '2026-11-22' });
  });

  it.each([
    ['2026-11-22', false],
    ['2026-11-23', true],
    ['2026-11-25', true],
    ['2026-11-29', true],
    ['2026-11-30', false],
  ])('%s의 주간 범위 포함 여부는 %s이다', (date, expected) => {
    expect(inRange(date, week)).toBe(expected);
  });
});
