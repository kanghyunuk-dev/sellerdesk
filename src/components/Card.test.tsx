// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Card } from './Card';

it('제목, 0건 배지, 작업 버튼과 본문을 표시한다', () => {
  render(
    <Card title="확인 필요" count={0} actions={<button type="button">다운로드</button>}>
      <p>카드 본문</p>
    </Card>,
  );

  expect(screen.getByRole('heading', { name: '확인 필요' })).toBeInTheDocument();
  expect(screen.getByText('0')).toHaveClass('bg-neutral-100', 'tabular-nums');
  expect(screen.getByRole('button', { name: '다운로드' })).toBeInTheDocument();
  expect(screen.getByText('카드 본문')).toBeInTheDocument();
});

it('숫자 0을 작업 영역 안에 표시한다', () => {
  render(<Card title="확인 필요" actions={0}>카드 본문</Card>);

  expect(screen.getByText('0')).toHaveClass('shrink-0');
});

it.each([undefined, null, false])('작업 값이 %s이면 영역을 만들지 않는다', (actions) => {
  const { container } = render(<Card title="확인 필요" actions={actions}>카드 본문</Card>);

  expect(container.querySelector('.shrink-0')).not.toBeInTheDocument();
});
