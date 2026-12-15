// @vitest-environment jsdom

import { render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { TrendPoint } from '@/types';
import { TrendChart } from './TrendChart';

it('화면 읽기 프로그램용 표에 날짜 범위와 주별 매출·순이익을 표시한다', () => {
  const points: TrendPoint[] = [
    {
      week_start: '2026-09-07',
      revenue_krw: 24_825_330,
      amazon_revenue_krw: 20_116_530,
      coupang_revenue_krw: 4_708_800,
      profit_krw: 9_471_583,
    },
    { week_start: '2026-09-14', revenue_krw: 0, amazon_revenue_krw: 0, coupang_revenue_krw: 0, profit_krw: null },
  ];
  render(<TrendChart points={points} />);

  const table = screen.getByRole('table', { name: '주별 매출·순이익' });
  expect(table.parentElement?.tagName).toBe('DIV');
  expect(table.parentElement).toHaveClass('sr-only');
  expect(table).not.toHaveClass('sr-only');
  expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
    '주', '매출', '순이익',
  ]);
  const rows = within(table).getAllByRole('row').slice(1);
  expect(rows).toHaveLength(points.length);
  expect(within(rows[0]).getAllByRole('cell').map((cell) => cell.textContent)).toEqual([
    '9/7~9/13', '24,825,330원', '9,471,583원',
  ]);
  expect(within(rows[1]).getAllByRole('cell').map((cell) => cell.textContent)).toEqual([
    '9/14~9/20', '0원', '—',
  ]);
});
