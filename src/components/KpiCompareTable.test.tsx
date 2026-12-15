// @vitest-environment jsdom

import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { WeeklyReport } from '@/types';
import { KpiCompareTable } from './KpiCompareTable';
import { TERM_TIPS } from './TermTooltip';

const report: WeeklyReport = {
  week: { start: '2026-11-23', end: '2026-11-29' },
  prev_week: { start: '2026-11-16', end: '2026-11-22' },
  headline: '결정할 일이 없습니다',
  current: {
    revenue_krw: 12_000, amazon_revenue_krw: 12_000, coupang_revenue_krw: 0,
    profit_krw: 2_400, amazon_profit_krw: 2_400, margin: 0.2, ad_spend_krw: 1_600,
  },
  previous: {
    revenue_krw: 10_000, amazon_revenue_krw: 10_000, coupang_revenue_krw: 0,
    profit_krw: 3_000, amazon_profit_krw: 3_000, margin: 0.3, ad_spend_krw: 2_000,
  },
  change: { revenue_krw: 0.2, profit_krw: -0.2, margin_pp: -0.1, ad_spend_krw: -0.2 },
  reorder: [],
  ad_loss: [],
  overdue: [],
  sku_rows: [],
  prev_sku_rows: [],
};

it('두 주의 KPI와 증감을 표시하고 광고비 감소를 긍정색으로 표시한다', () => {
  render(<KpiCompareTable report={report} />);

  const headers = screen.getAllByRole('columnheader').map((cell) => cell.textContent);
  expect(headers).toEqual(['지표', '11/23~11/29', '전주 11/16~11/22', '증감']);

  for (const [label, current, previous, change, color] of [
    ['매출', '12,000원', '10,000원', '+20.0%', 'text-emerald-700'],
    ['순이익(환불 제외)', '2,400원', '3,000원', '−20.0%', 'text-red-600'],
    ['마진율', '20.0%', '30.0%', '−10.0%p', 'text-red-600'],
    ['광고비', '1,600원', '2,000원', '−20.0%', 'text-emerald-700'],
  ]) {
    const row = screen.getByRole('rowheader', { name: label }).parentElement!;
    const cells = within(row).getAllByRole('cell');
    expect(cells.map((cell) => cell.textContent)).toEqual([current, previous, change]);
    expect(cells[2]).toHaveClass(color);
  }

  fireEvent.focus(screen.getByText('순이익(환불 제외)'));
  expect(screen.getByRole('tooltip')).toHaveTextContent(TERM_TIPS.profit);
});

it('반올림한 증감이 0이면 중립색으로 표시하고 광고비 증가를 부정색으로 표시한다', () => {
  render(<KpiCompareTable report={{
    ...report,
    change: { revenue_krw: 0.0004, profit_krw: null, margin_pp: -0.0004, ad_spend_krw: 0.2 },
  }} />);

  expect(screen.getByRole('cell', { name: '+0.0%' })).toHaveClass('text-neutral-500');
  expect(screen.getByRole('cell', { name: '+0.0%p' })).toHaveClass('text-neutral-500');
  expect(screen.getByRole('cell', { name: '+20.0%' })).toHaveClass('text-red-600');
  expect(screen.getByRole('cell', { name: '—' })).toHaveClass('text-neutral-400');
});

it('전주가 없으면 전주 데이터 없음과 대시를 표시한다', () => {
  render(<KpiCompareTable report={{ ...report, previous: null, change: null }} />);

  const previous = screen.getAllByRole('cell', { name: '전주 데이터 없음' });
  const changes = screen.getAllByRole('cell', { name: '—' });
  expect(previous).toHaveLength(4);
  expect(changes).toHaveLength(4);
  for (const cell of previous) {
    expect(cell).toHaveClass('text-neutral-500');
  }
  for (const cell of changes) {
    expect(cell).toHaveClass('text-neutral-400');
  }
});
