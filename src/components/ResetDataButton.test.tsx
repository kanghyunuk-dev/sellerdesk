// @vitest-environment jsdom

import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { useData, type DataContextValue } from '@/components/DataProvider';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { ResetDataButton } from './ResetDataButton';

vi.mock('@/components/DataProvider');

const reset = vi.fn<DataContextValue['reset']>();
const userData: DataContextValue = {
  ready: true,
  mode: 'user',
  dataset: null,
  settings: DEFAULT_SETTINGS,
  model: null,
  upload: async () => [],
  updateSettings: () => null,
  reset,
  storageError: false,
  loadError: false,
  aiComment: null,
  setAiComment: () => {},
};

const warning = '저장된 데이터와 설정을 모두 지웁니다. 되돌릴 수 없습니다.';

beforeEach(() => {
  reset.mockReset().mockResolvedValue(undefined);
  vi.mocked(useData).mockReturnValue(userData);
});

it('샘플 모드에서는 아무것도 표시하지 않는다', () => {
  vi.mocked(useData).mockReturnValue({ ...userData, mode: 'sample' });
  const { container } = render(<ResetDataButton />);

  expect(container).toBeEmptyDOMElement();
});

it('지우기 확인을 같은 자리에 펼치고 취소에 포커스를 둔다', async () => {
  const user = userEvent.setup();
  render(<ResetDataButton />);
  const initialButton = screen.getByRole('button', { name: '내 데이터 지우기' });
  expect(initialButton).not.toHaveFocus();

  await user.click(initialButton);

  expect(screen.getByText(warning)).toBeVisible();
  expect(screen.getByRole('button', { name: '지우기' })).toBeEnabled();
  expect(screen.getByRole('button', { name: '취소' })).toHaveFocus();
  expect(screen.queryByRole('button', { name: '내 데이터 지우기' })).not.toBeInTheDocument();
  expect(reset).not.toHaveBeenCalled();
});

it('취소하면 확인 문구를 닫고 처음 버튼에 포커스를 돌린다', async () => {
  const user = userEvent.setup();
  render(<ResetDataButton />);
  await user.click(screen.getByRole('button', { name: '내 데이터 지우기' }));

  await user.click(screen.getByRole('button', { name: '취소' }));

  expect(screen.queryByText(warning)).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: '내 데이터 지우기' })).toHaveFocus();
  expect(reset).not.toHaveBeenCalled();
});

it('지우는 동안 추가 호출을 막고 완료하면 확인을 닫는다', async () => {
  const user = userEvent.setup();
  const pending = Promise.withResolvers<void>();
  reset.mockReturnValueOnce(pending.promise);
  const { container, rerender } = render(<ResetDataButton />);
  await user.click(screen.getByRole('button', { name: '내 데이터 지우기' }));

  await user.click(screen.getByRole('button', { name: '지우기' }));

  const pendingButton = screen.getByRole('button', { name: '지우는 중…' });
  expect(pendingButton).toBeDisabled();
  expect(screen.getByRole('button', { name: '취소' })).toBeDisabled();
  expect(screen.getByRole('status')).toHaveTextContent('지우는 중…');
  await user.click(pendingButton);
  expect(reset).toHaveBeenCalledTimes(1);

  await act(async () => pending.resolve());
  expect(screen.queryByText(warning)).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: '내 데이터 지우기' })).toBeEnabled();

  vi.mocked(useData).mockReturnValue({ ...userData, mode: 'sample' });
  rerender(<ResetDataButton />);
  expect(container).toBeEmptyDOMElement();
});
