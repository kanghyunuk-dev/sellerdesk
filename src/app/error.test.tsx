// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import ErrorBoundary from './error';

afterEach(() => {
  vi.restoreAllMocks();
});

it('오류 안내를 보여 주고 다시 시도 버튼을 누르면 오류 경계를 재설정한다', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const reset = vi.fn();
  const user = userEvent.setup();

  render(<ErrorBoundary error={new Error('테스트 오류')} reset={reset} />);

  expect(screen.getByText('예상하지 못한 오류가 발생했습니다.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '저장 데이터 지우기' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '다시 시도' }));
  expect(reset).toHaveBeenCalledTimes(1);
});
