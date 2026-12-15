// @vitest-environment jsdom

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { KpiCard } from './KpiCard';

it.each([
  [0.233, false, '▲ 23.3% 전주 대비', 'text-emerald-700', '증가'],
  [-0.045, false, '▼ 4.5% 전주 대비', 'text-red-600', '감소'],
  [-0.045, true, '▼ 4.5% 전주 대비', 'text-emerald-700', '감소'],
  [0.123, true, '▲ 12.3% 전주 대비', 'text-red-600', '증가'],
  [0, false, '0.0% 전주 대비', 'text-neutral-500', null],
  [0.0004, false, '0.0% 전주 대비', 'text-neutral-500', null],
  [-0.0004, true, '0.0% 전주 대비', 'text-neutral-500', null],
  [null, false, '—', 'text-neutral-400', null],
] as const)('증감 %s(광고비 색 반전 %s)를 표시한다', (change, invert, text, color, direction) => {
  render(<KpiCard label="매출" value="1,234원" change={change} previousMissing={false} invert={invert} />);

  expect(screen.getByRole('heading', { name: '매출' })).toBeInTheDocument();
  expect(screen.getByText('1,234원')).toHaveClass('md:text-2xl', 'tabular-nums');
  const magnitude = direction ? text.slice(2) : text;
  const comparison = screen.getByText(magnitude, { selector: 'p' });
  expect(comparison).toHaveClass(color);

  if (direction) {
    const arrow = within(comparison).getByText(text[0]);
    const spokenDirection = within(comparison).getByText(direction);
    expect(arrow).toHaveAttribute('aria-hidden', 'true');
    expect(spokenDirection).toHaveClass('sr-only');
    expect(comparison.textContent?.replace(spokenDirection.textContent ?? '', '')).toBe(text);
    expect(comparison.textContent?.replace(arrow.textContent ?? '', '')).toBe(`${direction} ${magnitude}`);
  } else {
    expect(comparison.textContent).toBe(text);
  }
});

it('좁은 화면에서 KPI 숫자를 줄이고 긴 금액은 카드 안에서 줄바꿈한다', () => {
  render(<KpiCard label="매출" value="1,234,567,890원" change={null} previousMissing />);

  const value = screen.getByText('1,234,567,890원', { selector: 'p' });
  expect(value).toHaveClass('text-lg', 'max-md:tracking-tighter', 'md:text-2xl', '[overflow-wrap:anywhere]');
  expect(value).not.toHaveClass('text-2xl');
});

it('전주 데이터가 없으면 보조 색으로 안내한다', () => {
  render(<KpiCard label="매출" value="1,234원" change={null} previousMissing />);

  expect(screen.getByText('전주 데이터 없음')).toHaveClass('text-neutral-500');
});

it('제목의 라벨에 포커스하면 전달한 용어 설명을 표시한다', async () => {
  const user = userEvent.setup();
  const label = '순이익(환불 차감 전)';
  const tip = '환불은 차감하지 않았습니다.';
  render(<KpiCard label={label} tip={tip} value="1,234원" change={null} previousMissing />);

  const heading = screen.getByRole('heading', { name: label });
  const trigger = within(heading).getByText(label);
  expect(trigger).toHaveClass('decoration-dotted');

  await user.tab();

  expect(trigger).toHaveFocus();
  expect(screen.getByRole('tooltip')).toHaveTextContent(tip);
});

it('마진율 증감은 퍼센트포인트로 표시한다', () => {
  render(<KpiCard label="마진율" value="13.2%" change={0.012} previousMissing={false} kind="pp" />);

  const comparison = screen.getByText('1.2%p 전주 대비', { selector: 'p' });
  expect(comparison).toHaveClass('text-emerald-700');
  expect(comparison).toHaveTextContent(/^▲ 증가 1\.2%p 전주 대비$/);
});

it('마진율 증감이 0으로 반올림되면 화살표 없이 중립색으로 표시한다', () => {
  render(<KpiCard label="마진율" value="13.2%" change={-0.0003} previousMissing={false} kind="pp" />);

  const comparison = screen.getByText('0.0%p 전주 대비');
  expect(comparison).toHaveClass('text-neutral-500');
  expect(comparison.textContent).toBe('0.0%p 전주 대비');
});
