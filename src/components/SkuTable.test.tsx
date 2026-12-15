// @vitest-environment jsdom

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import type { Kpis, SkuRow } from '@/types';
import { HIGHLIGHT_CELL_CLASS, HIGHLIGHT_ROW_CLASS } from './rowAnchor';
import { SkuTable } from './SkuTable';
import { TERM_TIPS } from './TermTooltip';

const loss: SkuRow = {
  sku: 'LOSS/01',
  name: null,
  amazon_sales_usd: 100,
  amazon_revenue_krw: 140_000,
  coupang_revenue_krw: null,
  revenue_krw: 140_000,
  ad_spend_usd: 26,
  ad_spend_krw: 36_400,
  ad_sales_usd: 50,
  amazon_profit_krw: -7_000,
  coupang_profit_krw: null,
  profit_krw: -7_000,
  margin: -0.05,
  acos: 0.52,
  break_even_acos: 0.409,
  ad_status: 'loss',
};

const noAdSales: SkuRow = { ...loss, sku: 'LOSS-02', ad_sales_usd: 0, acos: null };
const normal: SkuRow = {
  ...loss,
  sku: 'NORMAL',
  name: '가상 드로잉 페이퍼',
  amazon_sales_usd: 50,
  amazon_revenue_krw: 70_000,
  revenue_krw: 70_000,
  acos: 0.4,
  ad_status: 'ok',
};
const noAds: SkuRow = { ...loss, sku: 'NO-ADS', ad_spend_usd: 0, ad_spend_krw: 0, acos: null, ad_status: 'none' };
const unknown: SkuRow = { ...loss, sku: 'UNKNOWN', break_even_acos: null, ad_status: null };

const totals: Kpis = {
  revenue_krw: 1_234_000,
  amazon_revenue_krw: 1_100_000,
  coupang_revenue_krw: 134_000,
  profit_krw: 308_500,
  amazon_profit_krw: 250_000,
  margin: 0.25,
  ad_spend_krw: 80_000,
};

it('열 머리와 용어 툴팁을 표시한다', async () => {
  const user = userEvent.setup();
  render(<SkuTable rows={[loss]} totals={totals} />);

  expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
    'SKU', '상품명', '아마존 매출', '쿠팡 매출', '순이익', '마진율', '광고비', 'ACoS', '손익분기 ACoS', '상태',
  ]);
  for (const [term, tip] of [
    ['쿠팡 매출', TERM_TIPS.coupang_revenue],
    ['순이익', TERM_TIPS.profit],
    ['마진율', '순이익 ÷ 매출. 원가 정보가 빠져 이익을 계산하지 못한 SKU·채널의 매출은 나누는 값에서 뺍니다.'],
    ['ACoS', TERM_TIPS.acos],
    ['손익분기 ACoS', TERM_TIPS.break_even_acos],
  ]) {
    const trigger = within(screen.getByRole('columnheader', { name: term })).getByText(term);
    expect(trigger).toHaveClass('decoration-dotted');
    await user.hover(trigger);
    expect(screen.getByRole('tooltip')).toHaveTextContent(tip);
    await user.unhover(trigger);
    await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument());
  }
});

it('입력 순서대로 표시하고 해시에 해당하는 SKU 행을 강조한다', () => {
  render(<SkuTable rows={[normal, { ...loss, coupang_profit_krw: 0 }]} totals={totals} highlightId="sku-LOSS%2F01" />);

  const rows = screen.getAllByRole('row').slice(1, -1);
  expect(rows.map((row) => within(row).getAllByRole('cell')[0].textContent)).toEqual(['NORMAL', 'LOSS/01']);
  expect(within(rows[0]).getByText('가상 드로잉 페이퍼')).toHaveClass('truncate');
  expect(within(rows[0]).getByText('가상 드로잉 페이퍼')).toHaveAttribute('title', '가상 드로잉 페이퍼');
  expect(rows[0]).not.toHaveClass(HIGHLIGHT_ROW_CLASS);
  expect(rows[1]).toHaveAttribute('id', 'sku-LOSS%2F01');
  expect(rows[1]).toHaveClass(HIGHLIGHT_ROW_CLASS);
  const cells = within(rows[1]).getAllByRole('cell');
  expect(cells.map((cell) => cell.textContent)).toEqual([
    'LOSS/01', '상품 마스터에 없음', '140,000원', '—', '-7,000원', '-5.0%', '36,400원', '52.0%', '40.9%', '광고 손실',
  ]);
  expect(cells[0]).toHaveClass('font-mono', HIGHLIGHT_CELL_CLASS);
  expect(within(cells[1]).getByText('상품 마스터에 없음')).toHaveClass('whitespace-nowrap', 'text-neutral-500');
  for (const cell of [cells[4], cells[5], cells[7]]) {
    expect(cell).toHaveClass('text-right', 'tabular-nums', 'text-red-600');
  }
});

it('순이익이 있는 행에만 빠진 채널을 금액 옆에 표시한다', () => {
  const rows: SkuRow[] = [
    loss,
    { ...loss, sku: 'COUPANG', amazon_profit_krw: null, coupang_profit_krw: 0, profit_krw: 0 },
    { ...normal, amazon_profit_krw: 10_000, coupang_profit_krw: 5_000, profit_krw: 15_000 },
    { ...unknown, amazon_profit_krw: null, profit_krw: null },
  ];
  render(<SkuTable rows={rows} totals={totals} />);

  const profitCells = screen.getAllByRole('row').slice(1, -1)
    .map((row) => within(row).getAllByRole('cell')[4]);
  expect(profitCells.map((cell) => cell.textContent)).toEqual([
    '-7,000원 쿠팡 제외', '0원 아마존 제외', '15,000원', '—',
  ]);
  expect(profitCells[0]).toHaveClass('text-red-600');
  expect(profitCells[3]).toHaveClass('text-neutral-400');
  for (const cell of profitCells) {
    expect(cell).toHaveClass('text-right', 'tabular-nums', 'whitespace-nowrap');
  }
  expect(within(profitCells[0]).getByText('쿠팡 제외')).toHaveClass('text-xs', 'text-neutral-500');
  expect(within(profitCells[1]).getByText('아마존 제외')).toHaveClass('text-xs', 'text-neutral-500');
});

it('계산된 KPI를 합계 행에 표시한다', () => {
  render(<SkuTable rows={[loss]} totals={totals} />);

  const row = screen.getByRole('row', { name: /^합계/ });
  expect(row.parentElement?.tagName).toBe('TFOOT');
  expect(within(row).getByRole('rowheader', { name: '합계' })).toHaveAttribute('colspan', '2');
  expect(within(row).getAllByRole('cell').map((cell) => cell.textContent)).toEqual([
    '1,100,000원', '134,000원', '308,500원', '25.0%', '80,000원', '', '', '',
  ]);
});

it.each([
  {
    row: loss,
    label: '광고 손실',
    color: 'text-red-700',
    tip: 'ACoS 52.0% > 손익분기 ACoS 40.9% — 광고비가 광고로 번 이익보다 큽니다',
  },
  {
    row: noAdSales,
    label: '광고 손실',
    color: 'text-red-700',
    tip: '광고 매출 없이 광고비 지출 — 광고비 36,400원',
  },
  {
    row: normal,
    label: '정상',
    color: 'text-emerald-700',
    tip: 'ACoS 40.0% ≤ 손익분기 ACoS 40.9%',
  },
])('$row.sku의 광고 상태 배지와 근거를 표시한다', async ({ row, label, color, tip }) => {
  const user = userEvent.setup();
  render(<SkuTable rows={[row]} totals={totals} />);

  const badge = screen.getByText(label);
  expect(badge).toHaveClass(color);
  expect(badge.parentElement).not.toHaveClass('underline');
  await user.hover(badge);
  expect(screen.getByRole('tooltip')).toHaveTextContent(tip);
});

it('광고 매출이 0인 손실 SKU의 ACoS를 회색 대시로 표시한다', () => {
  render(<SkuTable rows={[noAdSales]} totals={totals} />);

  const row = screen.getByRole('row', { name: /^LOSS-02 / });
  const acos = within(row).getAllByRole('cell')[7];
  expect(acos).toHaveTextContent(/^—$/);
  expect(acos).toHaveClass('text-neutral-400');
  expect(acos).not.toHaveClass('text-red-600');
});

it('광고가 없거나 상태를 계산할 수 없는 SKU를 구분한다', async () => {
  const user = userEvent.setup();
  render(<SkuTable rows={[noAds, unknown]} totals={totals} />);

  const badge = screen.getByText('광고 없음');
  expect(badge).toHaveClass('bg-neutral-100', 'text-neutral-500');
  await user.hover(badge);
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

  const row = screen.getByRole('row', { name: /^UNKNOWN/ });
  expect(within(row).getAllByRole('cell').at(-1)).toHaveTextContent(/^—$/);
});
