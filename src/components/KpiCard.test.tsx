// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { KpiCard } from './KpiCard';

it.each([
  [0.123, false, '▲ 12.3% 전주 대비', 'text-emerald-700'],
  [-0.045, false, '▼ 4.5% 전주 대비', 'text-red-600'],
  [-0.045, true, '▼ 4.5% 전주 대비', 'text-emerald-700'],
  [0.123, true, '▲ 12.3% 전주 대비', 'text-red-600'],
  [0, false, '0.0% 전주 대비', 'text-neutral-500'],
  [0.0004, false, '0.0% 전주 대비', 'text-neutral-500'],
  [-0.0004, true, '0.0% 전주 대비', 'text-neutral-500'],
  [null, false, '—', 'text-neutral-400'],
] as const)('증감 %s(광고비 색 반전 %s)를 표시한다', (change, invert, text, color) => {
  render(<KpiCard label="매출" value="1,234원" change={change} previousMissing={false} invert={invert} />);

  expect(screen.getByRole('heading', { name: '매출' })).toBeInTheDocument();
  expect(screen.getByText('1,234원')).toHaveClass('text-2xl', 'tabular-nums');
  expect(screen.getByText(text)).toHaveClass(color);
});

it('전주 데이터가 없으면 음영을 낮춰 안내한다', () => {
  render(<KpiCard label="매출" value="1,234원" change={null} previousMissing />);

  expect(screen.getByText('전주 데이터 없음')).toHaveClass('text-neutral-400');
});

it('마진율 증감은 퍼센트포인트로 표시한다', () => {
  render(<KpiCard label="마진율" value="13.2%" change={0.012} previousMissing={false} kind="pp" />);

  expect(screen.getByText('▲ 1.2%p 전주 대비')).toHaveClass('text-emerald-700');
});

it('마진율 증감이 0으로 반올림되면 화살표 없이 중립색으로 표시한다', () => {
  render(<KpiCard label="마진율" value="13.2%" change={-0.0003} previousMissing={false} kind="pp" />);

  expect(screen.getByText('0.0%p 전주 대비')).toHaveClass('text-neutral-500');
});
