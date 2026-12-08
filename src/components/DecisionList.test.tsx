// @vitest-environment jsdom

import { render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { DecisionList } from './DecisionList';

it.each([
  ['reorder', '발주', 'text-orange-700', '/inventory#sku-A%2F1'],
  ['ad_cut', '광고 축소', 'text-red-700', '/sku#sku-A%2F1'],
  ['overdue', '쿠팡 미납', 'text-red-700', '/inventory#po-PO%2F1'],
] as const)('%s 항목의 배지와 문구를 근거 링크 안에 표시한다', (kind, label, color, href) => {
  const item = { kind, sku: 'A/1', name: '<b>샘플 상품</b>', text: '결정할 일의 근거', href };
  render(<DecisionList items={[item]} />);

  const link = screen.getByRole('link');
  expect(link).toHaveAttribute('href', href);
  expect(within(link).getByText(label)).toHaveClass(color);
  expect(within(link).getByText(item.name)).toBeInTheDocument();
  expect(within(link).getByText(item.sku)).toHaveClass('text-neutral-500');
  expect(within(link).getByText(item.text)).toBeInTheDocument();
  expect(within(link).getByText('근거 →')).toBeInTheDocument();
});

it('상품명이 없으면 SKU를 표시한다', () => {
  render(<DecisionList items={[
    { kind: 'reorder', sku: 'A/1', name: null, text: '발주 수량 계산 불가', href: '/inventory#sku-A%2F1' },
  ]} />);

  expect(within(screen.getByRole('link')).getByText('A/1')).toBeInTheDocument();
});

it('상품명이 없으면 상품 마스터에 없음과 SKU를 보조 색으로 표시한다', () => {
  render(<DecisionList items={[
    { kind: 'ad_cut', sku: 'A/1', name: null, text: '광고 축소 검토', href: '/sku#sku-A%2F1' },
  ]} />);

  const link = screen.getByRole('link');
  expect(link).toHaveAccessibleName('광고 축소 상품 마스터에 없음 A/1 광고 축소 검토 근거 →');
  expect(within(link).getByText('상품 마스터에 없음')).toHaveClass('font-normal', 'text-neutral-500');
  expect(within(link).getByText('A/1')).toHaveClass('font-normal', 'text-neutral-500');
});

it('결정할 일이 없으면 빈 상태를 표시한다', () => {
  render(<DecisionList items={[]} />);

  expect(screen.getByText('결정할 일이 없습니다')).toBeInTheDocument();
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
});
