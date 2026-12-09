// @vitest-environment jsdom

import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clear } from '@/lib/store';
import { ErrorRecovery } from './ErrorRecovery';

vi.mock('@/lib/store', () => ({ clear: vi.fn() }));

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('오류 안내와 두 버튼을 보여 주고 다시 시도를 호출한다', async () => {
  const onRetry = vi.fn();
  const user = userEvent.setup();
  render(<ErrorRecovery error={new Error('테스트 오류')} onRetry={onRetry} />);

  expect(screen.getByRole('alert')).toHaveTextContent('예상하지 못한 오류가 발생했습니다.');
  expect(screen.getByRole('button', { name: '저장 데이터 지우기' })).toBeEnabled();
  await user.click(screen.getByRole('button', { name: '다시 시도' }));

  expect(onRetry).toHaveBeenCalledTimes(1);
});

it('저장 데이터를 지우는 동안 버튼을 비활성화하고 완료한 뒤 새로고침한다', async () => {
  const pending = Promise.withResolvers<void>();
  vi.mocked(clear).mockReturnValueOnce(pending.promise);
  const reload = vi.fn();
  const user = userEvent.setup();
  // jsdom에서 읽기 전용인 location.reload 대신 테스트용 location을 사용한다.
  vi.stubGlobal('window', Object.defineProperty(Object.create(window), 'location', {
    value: { reload },
  }));
  render(<ErrorRecovery error={new Error('테스트 오류')} onRetry={vi.fn()} />);

  await user.click(screen.getByRole('button', { name: '저장 데이터 지우기' }));

  const pendingButton = screen.getByRole('button', { name: '지우는 중…' });
  expect(pendingButton).toBeDisabled();
  await user.click(pendingButton);
  expect(clear).toHaveBeenCalledTimes(1);
  expect(reload).not.toHaveBeenCalled();

  await act(async () => pending.resolve());
  expect(reload).toHaveBeenCalledTimes(1);
});

it('받은 오류를 콘솔에 기록하고 화면에서 숨긴다', () => {
  const error = new Error('테스트 오류 상세');
  render(<ErrorRecovery error={error} onRetry={vi.fn()} />);

  expect(console.error).toHaveBeenCalledWith(error);
  expect(screen.queryByText(error.message, { exact: false })).not.toBeInTheDocument();
});
