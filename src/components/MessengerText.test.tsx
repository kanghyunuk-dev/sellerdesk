// @vitest-environment jsdom

import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MessengerText } from './MessengerText';

const reportText = '주간 리포트\n상품 <b>코팅 시트</b> (OF-LAM20)';
const failureMessage = '복사하지 못했습니다. 글을 직접 선택해 복사해 주세요.';
const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

function setClipboard(value: Partial<Clipboard> | undefined) {
  Object.defineProperty(navigator, 'clipboard', { value, configurable: true });
}

async function clickCopy(name = '복사') {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
}

afterEach(() => {
  if (originalClipboard) {
    Object.defineProperty(navigator, 'clipboard', originalClipboard);
  } else {
    Reflect.deleteProperty(navigator, 'clipboard');
  }
  vi.useRealTimers();
});

it('메신저용 글을 읽기 전용 글상자에 그대로 표시한다', () => {
  render(<MessengerText text={reportText} />);

  const textbox = screen.getByRole('textbox', { name: '메신저용 글' });
  expect(textbox).toHaveAttribute('readonly');
  expect(textbox).toHaveAttribute('rows', '14');
  expect(textbox).toHaveValue(reportText);
});

it('글을 복사하면 2초 동안 복사 성공을 표시한다', async () => {
  vi.useFakeTimers();
  const writeText = vi.fn().mockResolvedValue(undefined);
  setClipboard({ writeText });
  render(<MessengerText text={reportText} />);

  await clickCopy();

  expect(writeText).toHaveBeenCalledExactlyOnceWith(reportText);
  act(() => vi.advanceTimersByTime(1999));
  expect(screen.getByRole('button', { name: '복사했습니다' })).toBeEnabled();
  act(() => vi.advanceTimersByTime(1));
  expect(screen.getByRole('button', { name: '복사' })).toBeEnabled();
});

it('성공 표시 중 다시 복사하면 그때부터 2초간 표시한다', async () => {
  vi.useFakeTimers();
  const writeText = vi.fn().mockResolvedValue(undefined);
  setClipboard({ writeText });
  render(<MessengerText text={reportText} />);

  await clickCopy();
  act(() => vi.advanceTimersByTime(1000));
  await clickCopy('복사했습니다');

  expect(writeText).toHaveBeenCalledTimes(2);
  act(() => vi.advanceTimersByTime(1999));
  expect(screen.getByRole('button', { name: '복사했습니다' })).toBeEnabled();
  act(() => vi.advanceTimersByTime(1));
  expect(screen.getByRole('button', { name: '복사' })).toBeEnabled();
});

it.each([
  ['클립보드가 없을 때', undefined],
  ['writeText가 없을 때', {}],
  ['writeText가 거부될 때', { writeText: vi.fn().mockRejectedValue(new Error('복사 거부')) }],
  ['writeText에서 예외가 날 때', { writeText: () => { throw new Error('복사 실패'); } }],
])('%s 직접 복사 안내를 표시한다', async (_case, clipboard) => {
  setClipboard(clipboard);
  render(<MessengerText text={reportText} />);

  await clickCopy();

  expect(screen.getByRole('alert')).toHaveTextContent(failureMessage);
  expect(screen.getByRole('button', { name: '복사' })).toBeEnabled();
});

it('복사 실패 후 다시 눌러 성공하면 실패 안내를 지운다', async () => {
  vi.useFakeTimers();
  const writeText = vi.fn().mockRejectedValueOnce(new Error('복사 거부')).mockResolvedValueOnce(undefined);
  setClipboard({ writeText });
  render(<MessengerText text={reportText} />);

  await clickCopy();
  expect(screen.getByRole('alert')).toHaveTextContent(failureMessage);

  await clickCopy();
  expect(screen.getByRole('button', { name: '복사했습니다' })).toBeEnabled();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('복사 실패 후 글이 바뀌면 실패 안내를 지운다', async () => {
  setClipboard({ writeText: vi.fn().mockRejectedValue(new Error('복사 거부')) });
  const { rerender } = render(<MessengerText text={reportText} />);

  await clickCopy();
  expect(screen.getByRole('alert')).toHaveTextContent(failureMessage);

  rerender(<MessengerText text="새 주간 리포트" />);

  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: '복사' })).toBeEnabled();
});

it('글이 바뀌면 복사 성공 타이머를 정리하고 진행 중이던 복사의 결과를 무시한다', async () => {
  vi.useFakeTimers();
  const pendingCopy = Promise.withResolvers<void>();
  const writeText = vi.fn().mockResolvedValueOnce(undefined).mockReturnValueOnce(pendingCopy.promise);
  setClipboard({ writeText });
  const { rerender } = render(<MessengerText text={reportText} />);

  await clickCopy();
  expect(vi.getTimerCount()).toBe(1);
  await clickCopy('복사했습니다');

  rerender(<MessengerText text="새 주간 리포트" />);
  expect(screen.getByRole('button', { name: '복사' })).toBeEnabled();
  expect(vi.getTimerCount()).toBe(0);

  await act(async () => pendingCopy.resolve());
  expect(screen.getByRole('button', { name: '복사' })).toBeEnabled();
  expect(vi.getTimerCount()).toBe(0);
});

it('먼저 시작한 복사가 뒤늦게 실패해도 마지막 복사의 성공 표시를 유지한다', async () => {
  vi.useFakeTimers();
  const firstCopy = Promise.withResolvers<void>();
  const writeText = vi.fn().mockReturnValueOnce(firstCopy.promise).mockResolvedValueOnce(undefined);
  setClipboard({ writeText });
  render(<MessengerText text={reportText} />);

  await clickCopy();
  await clickCopy();
  await act(async () => firstCopy.reject(new Error('복사 거부')));

  expect(screen.getByRole('button', { name: '복사했습니다' })).toBeEnabled();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('언마운트할 때 성공 표시 타이머를 정리한다', async () => {
  vi.useFakeTimers();
  const pendingCopy = Promise.withResolvers<void>();
  const writeText = vi.fn().mockResolvedValueOnce(undefined).mockReturnValueOnce(pendingCopy.promise);
  setClipboard({ writeText });
  const { unmount } = render(<MessengerText text={reportText} />);

  await clickCopy();
  expect(vi.getTimerCount()).toBe(1);
  await clickCopy('복사했습니다');
  unmount();
  expect(vi.getTimerCount()).toBe(0);

  await act(async () => pendingCopy.resolve());
  expect(vi.getTimerCount()).toBe(0);
});
