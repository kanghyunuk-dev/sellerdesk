// @vitest-environment jsdom

import { act, render, renderHook, screen } from '@testing-library/react';
import { useSyncExternalStore } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { useHashTarget } from './useHashTarget';

vi.mock('react', async (importOriginal) => {
  const react = await importOriginal<typeof import('react')>();
  return { ...react, useSyncExternalStore: vi.fn(react.useSyncExternalStore) };
});

function TargetRow({ id, scrollIntoView }: { id: string; scrollIntoView: Element['scrollIntoView'] }) {
  return (
    <table>
      <tbody>
        <tr
          id={id}
          ref={(row) => {
            if (row) row.scrollIntoView = scrollIntoView;
          }}
        >
          <td>{id}</td>
        </tr>
      </tbody>
    </table>
  );
}

afterEach(() => {
  vi.mocked(useSyncExternalStore).mockClear();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', window.location.pathname);
});

it('처음 열 때 인코딩된 행 ID를 그대로 돌려주고 해당 행을 가운데로 스크롤한다', () => {
  window.history.replaceState(null, '', '#sku-A%2F1');
  const scrollIntoView = vi.fn();
  render(<TargetRow id="sku-A%2F1" scrollIntoView={scrollIntoView} />);

  const { result } = renderHook(() => useHashTarget());

  expect(result.current).toBe('sku-A%2F1');
  expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'center' });
});

it('같은 해시에서 모델이 바뀌어도 행으로 한 번만 스크롤한다', () => {
  window.history.replaceState(null, '', '#sku-A');
  const scrollIntoView = vi.fn();
  render(<TargetRow id="sku-A" scrollIntoView={scrollIntoView} />);

  const { result, rerender } = renderHook(({ modelVersion }) => useHashTarget(modelVersion), {
    initialProps: { modelVersion: 1 },
  });
  expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'center' });

  rerender({ modelVersion: 2 });

  expect(result.current).toBe('sku-A');
  expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'center' });
});

it('다른 해시로 바뀌면 새 행으로 한 번 스크롤한다', () => {
  window.history.replaceState(null, '', '#sku-A');
  const scrollFirstRow = vi.fn();
  const scrollSecondRow = vi.fn();
  render(
    <>
      <TargetRow id="sku-A" scrollIntoView={scrollFirstRow} />
      <TargetRow id="sku-B" scrollIntoView={scrollSecondRow} />
    </>,
  );
  const { result } = renderHook(() => useHashTarget());
  expect(scrollFirstRow).toHaveBeenCalledExactlyOnceWith({ block: 'center' });
  expect(scrollSecondRow).not.toHaveBeenCalled();

  act(() => {
    window.history.replaceState(null, '', '#sku-B');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });

  expect(result.current).toBe('sku-B');
  expect(scrollFirstRow).toHaveBeenCalledExactlyOnceWith({ block: 'center' });
  expect(scrollSecondRow).toHaveBeenCalledExactlyOnceWith({ block: 'center' });
});

it('해시가 사라졌다가 같은 해시로 돌아오면 행으로 다시 스크롤한다', () => {
  window.history.replaceState(null, '', '#sku-A');
  const scrollIntoView = vi.fn();
  render(<TargetRow id="sku-A" scrollIntoView={scrollIntoView} />);
  const { result } = renderHook(() => useHashTarget());
  expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'center' });

  act(() => {
    window.history.replaceState(null, '', window.location.pathname);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });

  expect(result.current).toBeNull();
  expect(scrollIntoView).toHaveBeenCalledTimes(1);

  act(() => {
    window.history.replaceState(null, '', '#sku-A');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });

  expect(result.current).toBe('sku-A');
  expect(scrollIntoView).toHaveBeenCalledTimes(2);
  expect(scrollIntoView).toHaveBeenLastCalledWith({ block: 'center' });
});

it('해시가 없으면 null을 돌려주고 해시가 바뀌면 새 행으로 스크롤한다', () => {
  const scrollIntoView = vi.fn();
  render(<TargetRow id="po-PO%207" scrollIntoView={scrollIntoView} />);
  const { result } = renderHook(() => useHashTarget());

  expect(result.current).toBeNull();
  expect(scrollIntoView).not.toHaveBeenCalled();

  act(() => {
    window.history.replaceState(null, '', '#po-PO%207');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });

  expect(result.current).toBe('po-PO%207');
  expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'center' });

  act(() => {
    window.history.replaceState(null, '', window.location.pathname);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });

  expect(result.current).toBeNull();
});

it('popstate 이벤트가 오면 새 해시를 읽고 해당 행으로 스크롤한다', () => {
  const scrollIntoView = vi.fn();
  render(<TargetRow id="po-PO-1" scrollIntoView={scrollIntoView} />);
  const { result } = renderHook(() => useHashTarget());

  expect(result.current).toBeNull();

  act(() => {
    window.history.pushState(null, '', '#po-PO-1');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });

  expect(result.current).toBe('po-PO-1');
  expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'center' });
});

it('pushState로 해시가 사라지면 currententrychange 이벤트를 받고 null을 돌려준다', async () => {
  const navigation = new EventTarget();
  vi.stubGlobal('navigation', navigation);
  window.history.replaceState(null, '', '#sku-A');
  const scrollIntoView = vi.fn();
  render(<TargetRow id="sku-A" scrollIntoView={scrollIntoView} />);
  const { result } = renderHook(() => useHashTarget());
  expect(result.current).toBe('sku-A');

  await act(async () => {
    window.history.pushState(null, '', window.location.pathname);
    navigation.dispatchEvent(new Event('currententrychange'));
  });

  expect(result.current).toBeNull();
  expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'center' });
});

it('currententrychange 알림을 마이크로태스크로 미루고 구독 해제 후에는 전달하지 않는다', async () => {
  const navigation = new EventTarget();
  vi.stubGlobal('navigation', navigation);
  renderHook(() => useHashTarget());
  const [[subscribe]] = vi.mocked(useSyncExternalStore).mock.calls;
  const onChange = vi.fn();
  const unsubscribe = subscribe(onChange);

  try {
    navigation.dispatchEvent(new Event('currententrychange'));
    expect(onChange).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(onChange).toHaveBeenCalledTimes(1);

    navigation.dispatchEvent(new Event('currententrychange'));
  } finally {
    unsubscribe();
  }

  await Promise.resolve();
  navigation.dispatchEvent(new Event('currententrychange'));
  await Promise.resolve();
  expect(onChange).toHaveBeenCalledTimes(1);
});

it('데이터가 준비되어 행이 생기면 같은 해시로 다시 스크롤한다', () => {
  window.history.replaceState(null, '', '#sku-A%2F1');
  const scrollIntoView = vi.fn();

  function Table({ ready }: { ready: boolean }) {
    const id = useHashTarget(ready);
    return ready && id ? <TargetRow id={id} scrollIntoView={scrollIntoView} /> : null;
  }

  const { rerender } = render(<Table ready={false} />);

  expect(screen.queryByRole('row')).not.toBeInTheDocument();
  expect(scrollIntoView).not.toHaveBeenCalled();

  rerender(<Table ready />);

  expect(screen.getByRole('row')).toHaveAttribute('id', 'sku-A%2F1');
  expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'center' });
});
