// @vitest-environment jsdom

import { render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { ActionList } from './ActionList';

it.each([
  ['stockout', '품절', 'text-red-700'],
  ['stockout_risk', '품절 위험', 'text-orange-700'],
  ['ad_loss', '광고 손실', 'text-red-700'],
  ['coupang_overdue', '쿠팡 미납', 'text-red-700'],
] as const)('%s 항목의 배지와 근거를 링크 안에 표시한다', (kind, label, color) => {
  const item = {
    kind,
    sku: 'SKU 01',
    title: '<b>샘플 상품</b>',
    detail: '확인이 필요한 근거',
    href: '/inventory#sku-SKU%2001',
  };
  render(<ActionList items={[item]} />);

  const link = screen.getByRole('link');
  expect(link).toHaveAttribute('href', item.href);
  expect(within(link).getByText(label)).toHaveClass(color);
  expect(within(link).getByText(item.title)).toBeInTheDocument();
  expect(within(link).getByText(item.sku)).toBeInTheDocument();
  expect(within(link).getByText(item.detail)).toBeInTheDocument();
  expect(within(link).getByText('근거 →')).toBeInTheDocument();
});

it('제목이 SKU와 같으면 링크에 SKU를 한 번만 표시한다', () => {
  render(<ActionList items={[{
    kind: 'stockout',
    sku: 'X-1',
    title: 'X-1',
    detail: '재고 0개',
    href: '/inventory#sku-X-1',
  }]} />);

  expect(screen.getByRole('link')).toHaveAccessibleName('품절 X-1 재고 0개 근거 →');
});

it('항목이 없으면 빈 상태를 표시한다', () => {
  render(<ActionList items={[]} />);

  expect(screen.getByText('확인할 항목이 없습니다')).toBeInTheDocument();
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
});
