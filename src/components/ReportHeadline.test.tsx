// @vitest-environment jsdom

import { render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { generateSample } from '@/lib/sample/generate';
import type { ReorderRow, WeeklyReport } from '@/types';
import { ReportHeadline } from './ReportHeadline';

const report: WeeklyReport = {
  week: { start: '2026-11-23', end: '2026-11-29' },
  prev_week: { start: '2026-11-16', end: '2026-11-22' },
  headline: '리포트 결론 문장',
  current: {
    revenue_krw: 12_345_678,
    amazon_revenue_krw: 12_345_678,
    coupang_revenue_krw: 0,
    profit_krw: 3_456_789,
    amazon_profit_krw: 3_456_789,
    margin: 0.28,
    ad_spend_krw: 1_000_000,
  },
  previous: {
    revenue_krw: 10_993_480,
    amazon_revenue_krw: 10_993_480,
    coupang_revenue_krw: 0,
    profit_krw: 3_619_674,
    amazon_profit_krw: 3_619_674,
    margin: 0.329,
    ad_spend_krw: 1_000_000,
  },
  change: { revenue_krw: 0.123, profit_krw: -0.045, margin_pp: -0.049, ad_spend_krw: 0 },
  reorder: [],
  ad_loss: [],
  overdue: [],
  sku_rows: [],
  prev_sku_rows: [],
};

it('전주 대비 증감과 종류별 결정 건수를 순서대로 표시한다', () => {
  const reorder: ReorderRow = {
    sku: 'SAMPLE-1',
    name: null,
    available: 10,
    inbound: 0,
    stock: 10,
    daily_demand: 1,
    days_of_cover: 10,
    lead_time_days: 30,
    threshold_days: 44,
    moq: null,
    suggested_qty: 80,
    status: 'risk',
  };
  render(<ReportHeadline report={{
    ...report,
    reorder: [reorder, { ...reorder, sku: 'SAMPLE-2' }],
    overdue: [{
      po_id: 'PO-1',
      sku: 'SAMPLE-3',
      name: null,
      expected_date: '2026-11-25',
      confirmed_qty: 10,
      received_qty: 0,
      shortfall_qty: 10,
      days_overdue: 4,
    }],
  }} />);

  expect(screen.getByText('전주 대비')).toBeInTheDocument();
  for (const [magnitude, symbol, direction, color] of [
    ['12.3%', '▲', '증가', 'text-emerald-700'],
    ['4.5%', '▼', '감소', 'text-red-600'],
  ]) {
    const comparison = screen.getByText(magnitude, { selector: 'p' });
    const arrow = within(comparison).getByText(symbol);
    const spokenDirection = within(comparison).getByText(direction);
    expect(comparison).toHaveClass(color);
    expect(arrow).toHaveAttribute('aria-hidden', 'true');
    expect(spokenDirection).toHaveClass('sr-only');
    expect(comparison.textContent?.replace(spokenDirection.textContent ?? '', '')).toBe(`${symbol} ${magnitude}`);
    expect(comparison.textContent?.replace(arrow.textContent ?? '', '')).toBe(`${direction} ${magnitude}`);
  }
  expect(screen.queryByText(/아마존/)).not.toBeInTheDocument();
  expect(screen.getByText('3건')).toBeInTheDocument();

  const items = screen.getAllByRole('listitem');
  expect(items.map((item) => item.textContent)).toEqual(['발주 2', '광고 축소 0', '쿠팡 미납 1']);
  expect(within(items[0]).getByText('발주 2')).toHaveClass('bg-orange-50');
  expect(within(items[1]).getByText('광고 축소 0')).toHaveClass('bg-neutral-100');
  expect(within(items[2]).getByText('쿠팡 미납 1')).toHaveClass('bg-red-50');
});

it('쿠팡 매출이 있으면 전체 증감 바로 아래에 아마존 증감을 표시한다', () => {
  const { report: sampleReport } = computeDashboard(generateSample(), DEFAULT_SETTINGS);
  if (sampleReport === null) throw new Error('샘플 데이터에 주간 리포트가 필요합니다');
  render(<ReportHeadline report={sampleReport} />);

  for (const [total, amazon] of [['23.3%', '0.1%'], ['26.4%', '7.6%']]) {
    const comparison = screen.getByText(`아마존 ${amazon}`, { selector: 'p' });
    const arrow = within(comparison).getByText('▼');
    const spokenDirection = within(comparison).getByText('감소');
    expect(comparison.previousElementSibling).toBe(screen.getByText(total, { selector: 'p' }));
    expect(comparison).toHaveClass('mt-1', 'text-xs', 'tabular-nums', 'text-red-600');
    expect(arrow).toHaveAttribute('aria-hidden', 'true');
    expect(spokenDirection).toHaveClass('sr-only');
    expect(comparison.textContent?.replace(spokenDirection.textContent ?? '', '')).toBe(`아마존 ▼ ${amazon}`);
    expect(comparison.textContent?.replace(arrow.textContent ?? '', '')).toBe(`아마존 감소 ${amazon}`);
  }
});

it('아마존 증감이 0.0%로 반올림되면 화살표와 화면 읽기용 방향 없이 중립색으로 표시한다', () => {
  render(<ReportHeadline report={{
    ...report,
    current: {
      ...report.current,
      amazon_revenue_krw: 10_993_481,
      coupang_revenue_krw: 1_352_197,
      amazon_profit_krw: 3_619_673,
    },
  }} />);

  const values = screen.getAllByText('아마존 0.0%', { selector: 'p' });
  expect(values).toHaveLength(2);
  for (const value of values) {
    expect(value).toHaveClass('text-neutral-500');
    expect(value.textContent).toBe('아마존 0.0%');
  }
});

it('증감이 0.0%로 반올림되면 화살표 없이 중립색으로 표시한다', () => {
  render(<ReportHeadline report={{
    ...report,
    change: { revenue_krw: 0.0004, profit_krw: -0.0004, margin_pp: null, ad_spend_krw: null },
  }} />);

  const values = screen.getAllByText('0.0%');
  expect(values).toHaveLength(2);
  for (const value of values) {
    expect(value).toHaveClass('text-neutral-500');
    expect(value.textContent).toBe('0.0%');
  }
  expect(screen.queryByText(/▲|▼|-0\.0%/)).not.toBeInTheDocument();
});

it('전주 데이터와 결정할 일이 없으면 주 날짜, 금액, 빈 상태를 표시한다', () => {
  render(<ReportHeadline report={{ ...report, previous: null, change: null }} />);

  expect(screen.getByText('11/23~11/29')).toBeInTheDocument();
  expect(screen.queryByText('전주 대비')).not.toBeInTheDocument();
  expect(screen.getByText('12,345,678원')).toHaveClass('text-neutral-900');
  expect(screen.getByText('3,456,789원')).toHaveClass('text-neutral-900');
  expect(screen.getByText('결정할 일이 없습니다')).toBeInTheDocument();
  expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  expect(screen.queryByText(/건$/)).not.toBeInTheDocument();
});

it('순이익과 순이익 증감이 없으면 주 날짜와 대시를 표시한다', () => {
  render(<ReportHeadline report={{
    ...report,
    current: { ...report.current, profit_krw: null },
    change: { revenue_krw: 0.123, profit_krw: null, margin_pp: null, ad_spend_krw: 0 },
  }} />);

  expect(screen.getByText('11/23~11/29')).toBeInTheDocument();
  expect(screen.getByText('12,345,678원')).toHaveClass('text-neutral-900');
  expect(screen.getByText('—')).toHaveClass('text-neutral-400');
});
