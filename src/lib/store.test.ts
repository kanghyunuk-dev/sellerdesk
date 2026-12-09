import { del, get, set } from 'idb-keyval';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyDataset } from './import/apply';
import { DEFAULT_SETTINGS } from './metrics/settings';
import { clear, load, save, STORE_KEY } from './store';

vi.mock('idb-keyval', () => ({ get: vi.fn(), set: vi.fn(), del: vi.fn() }));

const dataset = emptyDataset();
dataset.amazon_sales.push({
  date: '2026-11-29',
  sku: 'OF-LAM20',
  units_ordered: 2,
  ordered_product_sales_usd: 19.98,
});
const settings = { ...DEFAULT_SETTINGS, fx_krw_per_usd: 1_385.5 };
const record = { v: 1, dataset, settings };
const datasetWithoutInventory: Partial<typeof dataset> = { ...dataset };
delete datasetWithoutInventory.inventory;
const storageError = new Error('IndexedDB 오류');

beforeEach(() => {
  vi.resetAllMocks();
});

describe('load', () => {
  it('저장된 레코드가 없으면 null을 반환한다', async () => {
    vi.mocked(get).mockResolvedValueOnce(undefined);

    await expect(load()).resolves.toBeNull();
  });

  it('정상 레코드에서 정의된 데이터와 설정 필드만 반환한다', async () => {
    vi.mocked(get).mockResolvedValueOnce({
      ...record,
      extra: true,
      dataset: { ...dataset, extra: [] },
      settings: { ...settings, extra: 123 },
    });

    await expect(load()).resolves.toEqual({ dataset, settings });
    expect(STORE_KEY).toBe('sellerdesk');
    expect(get).toHaveBeenCalledExactlyOnceWith(STORE_KEY);
  });

  it.each<[string, unknown]>([
    ['객체가 아님', 'sellerdesk'],
    ['다른 버전', { ...record, v: 2 }],
    ['dataset 없음', { v: 1, settings }],
    ['dataset이 객체가 아님', { ...record, dataset: null }],
    ['재고 키 없음', { ...record, dataset: datasetWithoutInventory }],
    ['재고가 배열이 아님', { ...record, dataset: { ...dataset, inventory: {} } }],
    ['settings 없음', { v: 1, dataset }],
    ['settings가 객체가 아님', { ...record, settings: null }],
    ['환율 범위 위반', { ...record, settings: { ...settings, fx_krw_per_usd: 100 } }],
  ])('잘못된 레코드(%s)는 null을 반환한다', async (_label, stored) => {
    vi.mocked(get).mockResolvedValueOnce(stored);

    await expect(load()).resolves.toBeNull();
  });

  it('조회가 거부되면 null을 반환한다', async () => {
    vi.mocked(get).mockRejectedValueOnce(storageError);

    await expect(load()).resolves.toBeNull();
  });

  it('조회가 동기적으로 예외를 던지면 null을 반환한다', async () => {
    vi.mocked(get).mockImplementationOnce(() => {
      throw storageError;
    });

    await expect(load()).resolves.toBeNull();
  });
});

describe('save', () => {
  it('버전과 데이터와 설정을 레코드 하나로 저장하고 true를 반환한다', async () => {
    vi.mocked(set).mockResolvedValueOnce(undefined);

    await expect(save(dataset, settings)).resolves.toBe(true);
    expect(set).toHaveBeenCalledExactlyOnceWith(STORE_KEY, record);
  });

  it('저장이 거부되면 false를 반환한다', async () => {
    vi.mocked(set).mockRejectedValueOnce(storageError);

    await expect(save(dataset, settings)).resolves.toBe(false);
  });

  it('저장이 동기적으로 예외를 던지면 false를 반환한다', async () => {
    vi.mocked(set).mockImplementationOnce(() => {
      throw storageError;
    });

    await expect(save(dataset, settings)).resolves.toBe(false);
  });
});

describe('clear', () => {
  it('저장된 레코드의 키를 삭제한다', async () => {
    vi.mocked(del).mockResolvedValueOnce(undefined);

    await expect(clear()).resolves.toBeUndefined();
    expect(del).toHaveBeenCalledExactlyOnceWith(STORE_KEY);
  });

  it('삭제가 거부되어도 예외 없이 끝난다', async () => {
    vi.mocked(del).mockRejectedValueOnce(storageError);

    await expect(clear()).resolves.toBeUndefined();
  });

  it('삭제가 동기적으로 예외를 던져도 예외 없이 끝난다', async () => {
    vi.mocked(del).mockImplementationOnce(() => {
      throw storageError;
    });

    await expect(clear()).resolves.toBeUndefined();
  });
});
