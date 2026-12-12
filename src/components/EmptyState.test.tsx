// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { EmptyState } from './EmptyState';

it('빈 상태 제목과 설명, 제공된 링크를 표시한다', () => {
  render(
    <EmptyState title="표시할 데이터가 없습니다" description="파일을 올려 주세요.">
      <a href="/data">데이터 화면으로</a>
    </EmptyState>,
  );

  expect(screen.getByRole('heading', { name: '표시할 데이터가 없습니다' })).toBeInTheDocument();
  expect(screen.getByText('파일을 올려 주세요.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '데이터 화면으로' })).toHaveAttribute('href', '/data');
});

it('숫자 0을 추가 콘텐츠 영역 안에 표시한다', () => {
  render(<EmptyState title="표시할 데이터가 없습니다" description="파일을 올려 주세요.">{0}</EmptyState>);

  expect(screen.getByText('0')).toHaveClass('mt-3');
});

it.each([undefined, null, false])('추가 콘텐츠가 %s이면 영역을 만들지 않는다', (children) => {
  const { container } = render(<EmptyState title="표시할 데이터가 없습니다" description="파일을 올려 주세요.">{children}</EmptyState>);

  expect(container.querySelector('.mt-3')).not.toBeInTheDocument();
});
