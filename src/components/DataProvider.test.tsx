// @vitest-environment jsdom

import { renderHook, waitFor } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { DataProvider, useData } from './DataProvider';

describe('DataProvider', () => {
  it('서버 렌더링에서는 아직 샘플이 준비되지 않은 상태를 제공한다', () => {
    expect.assertions(1);

    function InitialState() {
      expect(useData()).toEqual({
        ready: false,
        mode: 'sample',
        dataset: null,
        settings: DEFAULT_SETTINGS,
        model: null,
      });
      return null;
    }

    renderToString(
      <DataProvider>
        <InitialState />
      </DataProvider>,
    );
  });

  it('샘플을 준비하면 기준일, 기본 환율, 확인 필요 항목 3건을 제공한다', async () => {
    const { result } = renderHook(useData, { wrapper: DataProvider });

    await waitFor(() => expect(result.current.ready).toBe(true));

    expect(result.current.mode).toBe('sample');
    expect(result.current.dataset).not.toBeNull();
    expect(result.current.settings.fx_krw_per_usd).toBe(1400);
    expect(result.current.model?.base_date).toBe('2026-11-29');
    expect(result.current.model?.actions).toHaveLength(3);
  });

  it('데이터와 설정이 같으면 다시 렌더링할 때 모델과 Context 값을 재사용한다', async () => {
    const { result, rerender } = renderHook(useData, { wrapper: DataProvider });

    await waitFor(() => expect(result.current.ready).toBe(true));
    const value = result.current;

    rerender();

    expect(result.current.dataset).toBe(value.dataset);
    expect(result.current.model).toBe(value.model);
    expect(result.current).toBe(value);
  });

  it('Provider 밖에서 useData를 호출하면 오류를 던진다', () => {
    expect(() => renderHook(useData)).toThrow('useData는 DataProvider 안에서만 쓸 수 있습니다');
  });
});
