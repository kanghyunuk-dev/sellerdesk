// @vitest-environment jsdom

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import type { OverdueRow } from '@/types';
import { OverdueTable } from './OverdueTable';
import { HIGHLIGHT_CELL_CLASS, HIGHLIGHT_ROW_CLASS } from './rowAnchor';

const overdue: OverdueRow = {
  po_id: 'PO/01',
  sku: 'SKU-01',
  name: null,
  expected_date: '2026-11-25',
  confirmed_qty: 1_500,
  received_qty: 1_380,
  shortfall_qty: 120,
  days_overdue: 4,
};

it('미납 수량과 지연 근거를 표시하고 해시에 해당하는 행을 강조한다', async () => {
  const user = userEvent.setup();
  render(<OverdueTable rows={[overdue]} baseDate="2026-11-29" highlightId="po-PO%2F01" />);

  expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
    'PO', 'SKU', '상품명', '확정', '입고', '부족', '입고 예정일', '지연',
  ]);
  const row = screen.getByRole('row', { name: /^PO\/01/ });
  expect(row).toHaveAttribute('id', 'po-PO%2F01');
  expect(row).toHaveClass(HIGHLIGHT_ROW_CLASS);
  const cells = within(row).getAllByRole('cell');
  expect(cells.map((cell) => cell.textContent)).toEqual([
    'PO/01', 'SKU-01', '상품 마스터에 없음', '1,500', '1,380', '120', '2026-11-25', '4일',
  ]);
  expect(cells[0]).toHaveClass('font-mono', HIGHLIGHT_CELL_CLASS);
  expect(cells[1]).toHaveClass('font-mono');
  expect(within(cells[2]).getByText('상품 마스터에 없음')).toHaveClass('whitespace-nowrap', 'text-neutral-500');
  expect(cells[5]).toHaveClass('text-red-600', 'text-right', 'tabular-nums');

  const delay = within(cells[7]).getByText('4일');
  expect(delay).not.toHaveClass('underline');
  await user.tab();
  expect(delay).toHaveFocus();
  expect(screen.getByRole('tooltip')).toHaveTextContent('기준일 2026-11-29 − 입고 예정일 2026-11-25');
});

it('미납 발주가 없으면 빈 상태를 표시한다', () => {
  render(<OverdueTable rows={[]} baseDate={null} />);

  expect(screen.getByText('미납 발주가 없습니다')).toBeInTheDocument();
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
});

it('같은 PO의 첫 행에만 id를 붙이고 해당 PO의 모든 행을 강조한다', () => {
  const rows = [
    { ...overdue, po_id: 'PO-1', sku: 'SKU-01' },
    { ...overdue, po_id: 'PO-2', sku: 'SKU-02' },
    { ...overdue, po_id: 'PO-1', sku: 'SKU-03' },
  ];
  const { container } = render(<OverdueTable rows={rows} baseDate="2026-11-29" highlightId="po-PO-1" />);

  const [first, second] = screen.getAllByRole('row', { name: /^PO-1 / });
  expect(container.querySelectorAll('#po-PO-1')).toHaveLength(1);
  expect(first).toHaveAttribute('id', 'po-PO-1');
  expect(second).not.toHaveAttribute('id');
  for (const row of [first, second]) {
    expect(row).toHaveClass(HIGHLIGHT_ROW_CLASS);
    expect(within(row).getAllByRole('cell')[0]).toHaveClass(HIGHLIGHT_CELL_CLASS);
  }
  const other = screen.getByRole('row', { name: /^PO-2 / });
  expect(other).toHaveAttribute('id', 'po-PO-2');
  expect(other).not.toHaveClass(HIGHLIGHT_ROW_CLASS);
});
