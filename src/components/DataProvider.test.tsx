// @vitest-environment jsdom

import { act, renderHook, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyDataset } from '@/lib/import/apply';
import { FILE_ERRORS } from '@/lib/import/read';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { toCsv } from '@/lib/sample/csv';
import { generateSample } from '@/lib/sample/generate';
import { clear, load, save } from '@/lib/store';
import type { FileKind, RecordByKind } from '@/types';
import { DataProvider, useData, type DataContextValue } from './DataProvider';

vi.mock('@/lib/store', () => ({ load: vi.fn(), save: vi.fn(), clear: vi.fn() }));

const sample = generateSample();
const higherFx = { ...DEFAULT_SETTINGS, fx_krw_per_usd: 2_000 };
const products = sample.products.slice(0, 1);
const sales = sample.amazon_sales.slice(-1);

function csvFile<K extends FileKind>(kind: K, rows: RecordByKind[K][]): File {
  return new File([toCsv(kind, rows)], `${kind}.csv`, { type: 'text/csv' });
}

async function renderReadyProvider() {
  const hook = renderHook(useData, { wrapper: DataProvider });
  await waitFor(() => expect(hook.result.current.ready).toBe(true));
  return hook;
}

function reportOf({ model }: DataContextValue) {
  const report = model?.report;
  if (!report) throw new Error('샘플 리포트가 필요합니다');
  return report;
}

describe('DataProvider', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(load).mockResolvedValue({ status: 'empty' });
    vi.mocked(save).mockResolvedValue(true);
    vi.mocked(clear).mockResolvedValue(undefined);
  });

  it('서버 렌더링에서는 아직 샘플이 준비되지 않은 상태를 제공한다', () => {
    expect.assertions(1);

    function InitialState() {
      expect(useData()).toEqual({
        ready: false,
        mode: 'sample',
        dataset: null,
        settings: DEFAULT_SETTINGS,
        model: null,
        upload: expect.any(Function),
        updateSettings: expect.any(Function),
        reset: expect.any(Function),
        storageError: false,
        loadError: false,
        aiComment: null,
        setAiComment: expect.any(Function),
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
    expect(result.current.loadError).toBe(false);
    expect(load).toHaveBeenCalledTimes(1);
    expect(save).not.toHaveBeenCalled();
  });

  it('StrictMode에서도 저장 데이터를 한 번만 읽는다', async () => {
    const { result } = renderHook(useData, {
      wrapper: ({ children }) => <StrictMode><DataProvider>{children}</DataProvider></StrictMode>,
    });

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('저장 데이터가 정상이면 내 데이터와 저장된 설정을 그대로 제공한다', async () => {
    const dataset = { ...emptyDataset(), products };
    vi.mocked(load).mockResolvedValue({ status: 'ok', dataset, settings: higherFx });

    const { result } = await renderReadyProvider();

    expect(result.current).toMatchObject({ mode: 'user', dataset, settings: higherFx, loadError: false });
    expect(save).not.toHaveBeenCalled();
  });

  it('저장 데이터가 잘못되면 빈 내 데이터와 읽기 오류를 제공한다', async () => {
    vi.mocked(load).mockResolvedValue({ status: 'invalid' });

    const { result } = await renderReadyProvider();

    expect(result.current).toMatchObject({
      mode: 'user',
      dataset: emptyDataset(),
      settings: DEFAULT_SETTINGS,
      loadError: true,
      model: { base_date: null },
    });
    expect(save).not.toHaveBeenCalled();
    expect(clear).not.toHaveBeenCalled();
  });

  it('샘플에서 상품 마스터를 올리면 올린 데이터만 저장한다', async () => {
    const { result } = await renderReadyProvider();

    await act(async () => {
      expect(await result.current.upload([csvFile('products', products)])).toEqual([
        { file_name: 'products.csv', kind: 'products', rows: products, errors: [], file_error: null },
      ]);
    });

    const dataset = { ...emptyDataset(), products };
    expect(result.current).toMatchObject({ mode: 'user', dataset, model: { base_date: null } });
    expect(save).toHaveBeenCalledExactlyOnceWith(dataset, DEFAULT_SETTINGS);
  });

  it('내 데이터에서 판매를 올리면 판매만 교체한다', async () => {
    vi.mocked(load).mockResolvedValue({ status: 'ok', dataset: sample, settings: higherFx });
    const { result } = await renderReadyProvider();

    await act(async () => {
      await result.current.upload([csvFile('amazon_sales', sales)]);
    });

    const dataset = { ...sample, amazon_sales: sales };
    expect(result.current.dataset).toEqual(dataset);
    expect(save).toHaveBeenCalledExactlyOnceWith(dataset, higherFx);
  });

  it('엑셀 파일만 올리면 오류를 반환하고 현재 값을 유지한다', async () => {
    const { result } = await renderReadyProvider();
    const value = result.current;

    await act(async () => {
      expect(await result.current.upload([new File([''], 'products.xlsx')])).toEqual([
        { file_name: 'products.xlsx', kind: null, rows: [], errors: [], file_error: FILE_ERRORS.notCsv },
      ]);
    });

    expect(result.current).toBe(value);
    expect(save).not.toHaveBeenCalled();
  });

  it('읽을 수 없는 파일이 있어도 결과 순서를 유지하고 유효한 파일을 반영한다', async () => {
    const file = csvFile('products', products);
    const bytes = await file.arrayBuffer();
    const read = Promise.withResolvers<ArrayBuffer>();
    vi.spyOn(file, 'arrayBuffer').mockReturnValue(read.promise);
    const unreadable = new File([''], 'unreadable.csv');
    const failedRead = vi.spyOn(unreadable, 'arrayBuffer').mockRejectedValue(new Error('읽기 실패'));
    const { result } = await renderReadyProvider();

    await act(async () => {
      const upload = result.current.upload([file, unreadable]);
      await Promise.resolve();
      expect(failedRead).toHaveBeenCalledTimes(1);
      read.resolve(bytes);
      expect(await upload).toEqual([
        { file_name: 'products.csv', kind: 'products', rows: products, errors: [], file_error: null },
        { file_name: 'unreadable.csv', kind: null, rows: [], errors: [], file_error: FILE_ERRORS.readFailed },
      ]);
    });

    expect(save).toHaveBeenCalledExactlyOnceWith({ ...emptyDataset(), products }, DEFAULT_SETTINGS);
  });

  it('파일을 읽는 동안 다른 업로드와 설정 변경이 끝나면 최신 상태에 반영한다', async () => {
    const file = csvFile('amazon_sales', sales);
    const bytes = await file.arrayBuffer();
    const read = Promise.withResolvers<ArrayBuffer>();
    vi.spyOn(file, 'arrayBuffer').mockReturnValue(read.promise);
    const { result } = await renderReadyProvider();

    await act(async () => {
      const upload = result.current.upload([file]);
      await result.current.upload([csvFile('products', products)]);
      expect(result.current.updateSettings(higherFx)).toBeNull();
      read.resolve(bytes);
      await upload;
    });

    const dataset = { ...emptyDataset(), products, amazon_sales: sales };
    expect(result.current).toMatchObject({ mode: 'user', dataset, settings: higherFx });
    expect(save).toHaveBeenLastCalledWith(dataset, higherFx);
  });

  it('업로드 저장에 실패해도 내 데이터를 유지하고 다시 저장하면 저장 오류를 지운다', async () => {
    vi.mocked(save).mockResolvedValueOnce(false);
    const { result } = await renderReadyProvider();

    await act(async () => {
      await result.current.upload([csvFile('products', products)]);
    });

    expect(result.current).toMatchObject({ mode: 'user', dataset: { ...emptyDataset(), products }, storageError: true });

    await act(async () => {
      await result.current.upload([csvFile('amazon_sales', sales)]);
    });

    expect(result.current.storageError).toBe(false);
  });

  it('저장 데이터를 읽지 못한 뒤 정상 업로드하면 읽기 오류를 지운다', async () => {
    vi.mocked(load).mockResolvedValue({ status: 'invalid' });
    const { result } = await renderReadyProvider();

    await act(async () => {
      await result.current.upload([csvFile('products', products)]);
    });

    expect(result.current.loadError).toBe(false);
  });

  it('범위를 벗어난 환율의 사유를 반환하고 기존 설정을 유지한다', async () => {
    vi.mocked(load).mockResolvedValue({ status: 'ok', dataset: sample, settings: higherFx });
    const { result } = await renderReadyProvider();

    act(() => {
      expect(result.current.updateSettings({ ...higherFx, fx_krw_per_usd: 100 }))
        .toBe('500~3,000 사이의 숫자를 입력해 주세요');
    });

    expect(result.current.settings).toBe(higherFx);
    expect(save).not.toHaveBeenCalled();
  });

  it('샘플 모드에서는 설정에 맞게 매출을 다시 계산하고 저장하지 않는다', async () => {
    const { result } = await renderReadyProvider();
    const revenue = result.current.model?.report?.current.revenue_krw ?? 0;
    expect(revenue).toBeGreaterThan(0);

    act(() => {
      expect(result.current.updateSettings(higherFx)).toBeNull();
    });

    expect(result.current.settings).toBe(higherFx);
    expect(result.current.model?.report?.current.revenue_krw).toBeGreaterThan(revenue);
    expect(save).not.toHaveBeenCalled();
  });

  it('내 데이터 모드에서는 새 설정을 데이터와 함께 저장한다', async () => {
    vi.mocked(load).mockResolvedValue({ status: 'ok', dataset: sample, settings: DEFAULT_SETTINGS });
    const { result } = await renderReadyProvider();

    await act(async () => {
      expect(result.current.updateSettings(higherFx)).toBeNull();
    });

    expect(result.current.settings).toBe(higherFx);
    expect(save).toHaveBeenCalledExactlyOnceWith(sample, higherFx);
  });

  it('설정 저장 실패를 알리고, 다시 저장하면 저장 오류와 읽기 오류를 지운다', async () => {
    vi.mocked(load).mockResolvedValue({ status: 'invalid' });
    vi.mocked(save).mockResolvedValueOnce(false);
    const { result } = await renderReadyProvider();

    await act(async () => {
      result.current.updateSettings(higherFx);
    });

    expect(result.current).toMatchObject({ settings: higherFx, storageError: true, loadError: true });

    await act(async () => {
      result.current.updateSettings(DEFAULT_SETTINGS);
    });

    expect(result.current).toMatchObject({ storageError: false, loadError: false });
  });

  it('저장 데이터가 지워진 뒤 기본 설정과 샘플로 돌아가고 저장 오류를 지운다', async () => {
    vi.mocked(load).mockResolvedValue({ status: 'invalid' });
    vi.mocked(save).mockResolvedValueOnce(false);
    const deletion = Promise.withResolvers<void>();
    vi.mocked(clear).mockReturnValue(deletion.promise);
    const { result } = await renderReadyProvider();

    await act(async () => {
      result.current.updateSettings(higherFx);
    });

    let reset!: Promise<void>;
    act(() => {
      reset = result.current.reset();
    });
    expect(clear).toHaveBeenCalledTimes(1);
    expect(result.current).toMatchObject({ mode: 'user', loadError: true, storageError: true });

    await act(async () => {
      deletion.resolve();
      await reset;
    });

    expect(result.current).toMatchObject({
      mode: 'sample',
      settings: DEFAULT_SETTINGS,
      dataset: sample,
      model: { base_date: '2026-11-29' },
      loadError: false,
      storageError: false,
    });
    expect(save).toHaveBeenCalledExactlyOnceWith(emptyDataset(), higherFx);
  });

  it('초기화 중에 읽은 파일은 초기화가 끝난 데이터와 설정에 반영한다', async () => {
    vi.mocked(load).mockResolvedValue({ status: 'ok', dataset: sample, settings: higherFx });
    const deletion = Promise.withResolvers<void>();
    vi.mocked(clear).mockReturnValue(deletion.promise);
    const file = csvFile('products', products);
    const bytes = await file.arrayBuffer();
    vi.spyOn(file, 'arrayBuffer').mockResolvedValue(bytes);
    const { result } = await renderReadyProvider();

    await act(async () => {
      const upload = result.current.upload([file]);
      const reset = result.current.reset();
      await Promise.resolve();
      await Promise.resolve();
      expect(save).not.toHaveBeenCalled();
      deletion.resolve();
      await Promise.all([reset, upload]);
    });

    const dataset = { ...emptyDataset(), products };
    expect(result.current).toMatchObject({ mode: 'user', dataset, settings: DEFAULT_SETTINGS });
    expect(save).toHaveBeenCalledExactlyOnceWith(dataset, DEFAULT_SETTINGS);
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

  it('현재 리포트의 코멘트를 메모리에만 두고 null로 지울 수 있다', async () => {
    vi.mocked(load).mockResolvedValue({ status: 'ok', dataset: sample, settings: DEFAULT_SETTINGS });
    const { result } = await renderReadyProvider();
    const report = reportOf(result.current);
    expect(result.current.aiComment).toBeNull();

    act(() => result.current.setAiComment('코멘트', report));

    expect(result.current.aiComment).toBe('코멘트');
    expect(result.current.model?.report).toBe(report);

    act(() => result.current.setAiComment(null, report));

    expect(result.current.aiComment).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it.each<{ action: string; update: (data: DataContextValue) => unknown }>([
    { action: '설정 변경', update: (data) => data.updateSettings(higherFx) },
    { action: '파일 업로드', update: (data) => data.upload([csvFile('products', products)]) },
    { action: '초기화', update: (data) => data.reset() },
  ])('$action 후에는 이전 리포트의 코멘트를 지운다', async ({ update }) => {
    vi.mocked(load).mockResolvedValue({ status: 'ok', dataset: sample, settings: DEFAULT_SETTINGS });
    const { result } = await renderReadyProvider();
    const report = reportOf(result.current);
    act(() => result.current.setAiComment('코멘트', report));
    expect(result.current.aiComment).toBe('코멘트');

    await act(async () => {
      await update(result.current);
    });

    expect(reportOf(result.current)).not.toBe(report);
    expect(result.current.aiComment).toBeNull();
  });

  it('이전 리포트의 늦은 응답은 현재 코멘트에 영향을 주지 않는다', async () => {
    const { result } = await renderReadyProvider();
    const previousReport = reportOf(result.current);
    const { setAiComment } = result.current;

    act(() => {
      expect(result.current.updateSettings(higherFx)).toBeNull();
    });
    const currentReport = reportOf(result.current);
    expect(currentReport).not.toBe(previousReport);

    act(() => setAiComment('늦게 온 코멘트', previousReport));
    expect(result.current.aiComment).toBeNull();

    act(() => result.current.setAiComment('현재 코멘트', currentReport));
    act(() => setAiComment('이전 리포트의 또 다른 코멘트', previousReport));
    expect(result.current.aiComment).toBe('현재 코멘트');
  });

  it('Provider 밖에서 useData를 호출하면 오류를 던진다', () => {
    expect(() => renderHook(useData)).toThrow('useData는 DataProvider 안에서만 쓸 수 있습니다');
  });
});
