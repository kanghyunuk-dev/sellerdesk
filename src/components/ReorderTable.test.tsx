// @vitest-environment jsdom

import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import type { ReorderRow } from '@/types';
import { ReorderTable } from './ReorderTable';
import { HIGHLIGHT_CELL_CLASS, HIGHLIGHT_ROW_CLASS } from './rowAnchor';
import { TERM_TIPS } from './TermTooltip';

const risk: ReorderRow = {
  sku: 'RISK/01',
  name: '가상 라벨 스티커',
  available: 200,
  inbound: 40,
  stock: 240,
  daily_demand: 10,
  days_of_cover: 24,
  lead_time_days: 40,
  threshold_days: 54,
  moq: 1_500,
  suggested_qty: 1_500,
  status: 'risk',
};

const stockout: ReorderRow = {
  ...risk,
  sku: 'STOCKOUT',
  available: 0,
  inbound: 0,
  stock: 0,
  daily_demand: 3.2,
  days_of_cover: 0,
  moq: 100,
  suggested_qty: 320,
  status: 'stockout',
};

const normal: ReorderRow = {
  ...risk,
  sku: 'NORMAL',
  available: 1_960,
  stock: 2_000,
  days_of_cover: 200,
  suggested_qty: null,
  status: 'ok',
};

const noDemand: ReorderRow = {
  ...risk,
  sku: 'NO-DEMAND',
  name: null,
  daily_demand: 0,
  days_of_cover: null,
  lead_time_days: null,
  threshold_days: null,
  moq: null,
  suggested_qty: null,
  status: 'no_demand',
};

it('발주 추천 열과 용어 툴팁을 표시한다', async () => {
  const user = userEvent.setup();
  render(<ReorderTable rows={[risk]} settings={DEFAULT_SETTINGS} />);

  expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
    '상태', 'SKU', '상품명', '재고(가용 + 입고 예정)', '일평균 수요', '소진 예상일', '리드타임', '기준 일수', '추천 수량',
  ]);
  for (const [term, tip] of [
    ['재고(가용 + 입고 예정)', TERM_TIPS.stock],
    ['일평균 수요', TERM_TIPS.daily_demand],
    ['소진 예상일', TERM_TIPS.days_of_cover],
    ['기준 일수', TERM_TIPS.threshold_days],
    ['추천 수량', 'max(일평균 수요 × (리드타임 + 목표 보유일) − 재고, MOQ). 품절·품절 위험일 때만 계산합니다.'],
  ]) {
    const trigger = within(screen.getByRole('columnheader', { name: term })).getByText(term);
    await user.hover(trigger);
    expect(screen.getByRole('tooltip')).toHaveTextContent(tip);
    await user.unhover(trigger);
    await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument());
  }
});

it('입력 순서를 유지하고 발주 수치, MOQ, 빈 값과 해시 강조를 표시한다', () => {
  render(<ReorderTable rows={[risk, stockout, normal, noDemand]} settings={DEFAULT_SETTINGS} highlightId="sku-RISK%2F01" />);

  const rows = screen.getAllByRole('row').slice(1);
  expect(rows.map((row) => within(row).getAllByRole('cell')[1].textContent)).toEqual([
    'RISK/01', 'STOCKOUT', 'NORMAL', 'NO-DEMAND',
  ]);
  expect(rows[0]).toHaveAttribute('id', 'sku-RISK%2F01');
  expect(rows[0]).toHaveClass(HIGHLIGHT_ROW_CLASS);
  expect(rows[1]).not.toHaveClass(HIGHLIGHT_ROW_CLASS);

  const riskCells = within(rows[0]).getAllByRole('cell');
  expect(riskCells[0]).toHaveClass(HIGHLIGHT_CELL_CLASS);
  expect(riskCells.slice(3).map((cell) => cell.textContent)).toEqual(['240', '10.0', '24일', '40일', '54일', '1,500 MOQ']);
  for (const cell of riskCells.slice(3)) expect(cell).toHaveClass('text-right', 'tabular-nums');
  expect(screen.getByText('MOQ')).toHaveClass('text-neutral-500');
  expect(within(rows[1]).getByRole('cell', { name: '320' })).toBeInTheDocument();
  expect(within(rows[2]).getAllByRole('cell').at(-1)).toHaveTextContent('—');
  const noDemandCells = within(rows[3]).getAllByRole('cell');
  expect(noDemandCells.slice(2).map((cell) => cell.textContent)).toEqual([
    '상품 마스터에 없음', '240', '0.0', '—', '—', '—', '—',
  ]);
  expect(within(noDemandCells[2]).getByText('상품 마스터에 없음')).toHaveClass('whitespace-nowrap', 'text-neutral-500');
});

it.each([
  [stockout, '품절', 'text-red-700', '재고 0개 · 일평균 수요 3.2개'],
  [risk, '품절 위험', 'text-orange-700', '소진 예상 24일 < 리드타임 40일 + 안전재고 14일 = 54일'],
  [normal, '정상', 'text-emerald-700', null],
  [noDemand, '수요 없음', 'text-neutral-500', null],
] as const)('%s 행의 상태 배지 %s와 근거를 표시한다', async (row, label, color, tip) => {
  const user = userEvent.setup();
  render(<ReorderTable rows={[row]} settings={DEFAULT_SETTINGS} />);

  const badge = screen.getByText(label);
  expect(badge).toHaveClass(color);
  expect(badge.parentElement).not.toHaveClass('underline');
  await user.hover(badge);
  if (tip === null) expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  else expect(screen.getByRole('tooltip')).toHaveTextContent(tip);
});

it.each([
  ['가상 라벨 스티커', '상품 마스터에 리드타임(lead_time_days)이 없어 품절 위험을 판정하지 못했습니다. 리드타임을 채우면 계산합니다.'],
  [null, '상품 마스터에 없는 SKU라 리드타임을 알 수 없어 품절 위험을 판정하지 못했습니다. 상품 마스터에 추가하면 계산합니다.'],
])('상품명 %s인 리드타임 없음 상태를 회색 배지로 표시하고 포커스하면 이유를 설명한다', (name, tip) => {
  const row: ReorderRow = {
    ...risk,
    name,
    lead_time_days: null,
    threshold_days: null,
    suggested_qty: null,
    status: 'no_lead_time',
  };
  render(<ReorderTable rows={[row]} settings={DEFAULT_SETTINGS} />);

  const badge = screen.getByText('리드타임 없음');
  const trigger = badge.parentElement;
  expect(badge).toHaveClass('bg-neutral-100', 'text-neutral-500');
  expect(trigger).not.toHaveClass('underline');

  act(() => trigger?.focus());

  expect(trigger).toHaveFocus();
  expect(screen.getByRole('tooltip')).toHaveTextContent(tip);
});

it('발주 추천 행이 없으면 빈 상태를 표시한다', () => {
  render(<ReorderTable rows={[]} settings={DEFAULT_SETTINGS} />);

  expect(screen.getByText('재고 데이터가 없습니다')).toBeInTheDocument();
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
});
