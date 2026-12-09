// @vitest-environment jsdom

import { render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { SettlementSummaryRow } from '@/types';
import { SettlementTable } from './SettlementTable';

const rows: SettlementSummaryRow[] = [
  {
    settlement_id: '<b>정산-B</b>',
    start: '2026-11-02',
    end: '2026-11-15',
    sales_usd: 1234.56,
    fees_usd: -25.5,
    refund_usd: -4.25,
    other_usd: 0,
    total_usd: 1204.81,
  },
  {
    settlement_id: '정산-A',
    start: '2026-11-16',
    end: '2026-11-29',
    sales_usd: 200,
    fees_usd: -12,
    refund_usd: 0,
    other_usd: 5,
    total_usd: 193,
  },
];

it('정산 표의 열 머리 일곱 개를 지정된 순서로 표시한다', () => {
  render(<SettlementTable rows={rows} />);

  expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
    '정산 ID', '기간', '판매', '수수료', '환불', '기타', '합계',
  ]);
});

it('받은 순서대로 정산 ID와 기간, 부호를 유지한 달러 금액을 표시한다', () => {
  render(<SettlementTable rows={rows} />);

  const [, body] = screen.getAllByRole('rowgroup');
  const cellsByRow = within(body).getAllByRole('row').map((row) =>
    within(row).getAllByRole('cell').map((cell) => cell.textContent),
  );
  expect(cellsByRow).toEqual([
    ['<b>정산-B</b>', '2026-11-02 ~ 2026-11-15', '$1,234.56', '-$25.50', '-$4.25', '$0.00', '$1,204.81'],
    ['정산-A', '2026-11-16 ~ 2026-11-29', '$200.00', '-$12.00', '$0.00', '$5.00', '$193.00'],
  ]);
});

it('정산 행이 없으면 표 대신 빈 상태를 표시한다', () => {
  render(<SettlementTable rows={[]} />);

  expect(screen.getByText('정산 데이터가 없습니다')).toBeInTheDocument();
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
});
