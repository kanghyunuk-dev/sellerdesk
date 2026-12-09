import { del, get, set } from 'idb-keyval';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyDataset } from './import/apply';
import { DEFAULT_SETTINGS } from './metrics/settings';
import { generateSample } from './sample/generate';
import { clear, load, save, STORE_KEY } from './store';

vi.mock('idb-keyval', () => ({ get: vi.fn(), set: vi.fn(), del: vi.fn() }));

const sale = {
  date: '2026-11-29',
  sku: 'OF-LAM20',
  units_ordered: 2,
  ordered_product_sales_usd: 19.98,
};
const saleWithoutSku = {
  date: sale.date,
  units_ordered: sale.units_ordered,
  ordered_product_sales_usd: sale.ordered_product_sales_usd,
};
const productWithNulls = {
  sku: sale.sku,
  name: '코팅 시트 20매',
  unit_cost_krw: null,
  amazon_landing_cost_krw: null,
  coupang_inbound_cost_krw: null,
  lead_time_days: null,
  moq: null,
  amazon_referral_rate: null,
  amazon_fba_fee_usd: null,
  coupang_supply_price_krw: null,
};
const settlement = {
  settlement_id: 'ST-01',
  posted_date: sale.date,
  sku: null,
  amount_type: 'refund',
  amount_usd: -9.99,
};
const dataset = { ...emptyDataset(), amazon_sales: [sale] };
const settings = { ...DEFAULT_SETTINGS, fx_krw_per_usd: 1_385.5 };
const record = { v: 1, dataset, settings };
const datasetWithoutInventory: Partial<typeof dataset> = { ...dataset };
delete datasetWithoutInventory.inventory;
const storageError = new Error('IndexedDB 오류');

beforeEach(() => {
  vi.resetAllMocks();
});

describe('load', () => {
  it('저장된 레코드가 없으면 empty를 반환한다', async () => {
    vi.mocked(get).mockResolvedValueOnce(undefined);

    await expect(load()).resolves.toEqual({ status: 'empty' });
  });

  it('정상 레코드에서 정의된 데이터와 설정 필드만 반환한다', async () => {
    vi.mocked(get).mockResolvedValueOnce({
      ...record,
      extra: true,
      dataset: { ...dataset, extra: [] },
      settings: { ...settings, extra: 123 },
    });

    await expect(load()).resolves.toEqual({ status: 'ok', dataset, settings });
    expect(STORE_KEY).toBe('sellerdesk');
    expect(get).toHaveBeenCalledExactlyOnceWith(STORE_KEY);
  });

  it.each<[string, unknown]>([
    ['객체가 아님', 'sellerdesk'],
    ['null이 저장됨', null],
    ['다른 버전', { ...record, v: 2 }],
    ['dataset 없음', { v: 1, settings }],
    ['dataset이 객체가 아님', { ...record, dataset: null }],
    ['재고 키 없음', { ...record, dataset: datasetWithoutInventory }],
    ['재고가 배열이 아님', { ...record, dataset: { ...dataset, inventory: {} } }],
    ['settings 없음', { v: 1, dataset }],
    ['settings가 객체가 아님', { ...record, settings: null }],
    ['환율 범위 위반', { ...record, settings: { ...settings, fx_krw_per_usd: 100 } }],
  ])('잘못된 레코드(%s)는 invalid를 반환한다', async (_label, stored) => {
    vi.mocked(get).mockResolvedValueOnce(stored);

    await expect(load()).resolves.toEqual({ status: 'invalid' });
  });

  it.each<[string, unknown]>([
    ['판매 행이 null', { ...dataset, amazon_sales: [null] }],
    ['판매 배열에 빈 슬롯이 있음', { ...dataset, amazon_sales: Array<unknown>(1) }],
    ['판매 수량이 문자열', { ...dataset, amazon_sales: [{ ...sale, units_ordered: '2' }] }],
    ['판매 수량이 음수', { ...dataset, amazon_sales: [{ ...sale, units_ordered: -1 }] }],
    ['판매 수량이 안전한 정수 범위 밖', { ...dataset, amazon_sales: [{ ...sale, units_ordered: Number.MAX_SAFE_INTEGER + 1 }] }],
    ['필수 SKU가 없음', { ...dataset, amazon_sales: [saleWithoutSku] }],
    ['필수 SKU가 null', { ...dataset, amazon_sales: [{ ...sale, sku: null }] }],
    ['정산 유형 오류', { ...dataset, amazon_settlement: [{ ...settlement, amount_type: 'fee' }] }],
    ['판매 날짜 오류', { ...dataset, amazon_sales: [{ ...sale, date: '2026-02-30' }] }],
    ['판매 금액이 NaN', { ...dataset, amazon_sales: [{ ...sale, ordered_product_sales_usd: NaN }] }],
    ['판매 금액이 음수', { ...dataset, amazon_sales: [{ ...sale, ordered_product_sales_usd: -19.98 }] }],
    ['정산 금액이 무한대', { ...dataset, amazon_settlement: [{ ...settlement, amount_usd: Infinity }] }],
    ['상품 수수료율이 범위 밖', { ...dataset, products: [{ ...productWithNulls, amazon_referral_rate: 1 }] }],
  ])('잘못된 행(%s)이 있으면 레코드를 건드리지 않고 invalid를 반환한다', async (_label, storedDataset) => {
    vi.mocked(get).mockResolvedValueOnce({ ...record, dataset: storedDataset });

    await expect(load()).resolves.toEqual({ status: 'invalid' });
    expect(del).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
  });

  it('선택 필드의 null과 음수 정산 금액을 받아들이고 행의 추가 필드를 보존한다', async () => {
    const storedDataset = {
      ...dataset,
      products: [{ ...productWithNulls, extra: true }],
      amazon_settlement: [settlement],
    };
    vi.mocked(get).mockResolvedValueOnce({ ...record, dataset: storedDataset });

    await expect(load()).resolves.toEqual({ status: 'ok', dataset: storedDataset, settings });
  });

  it('샘플 데이터와 기본 설정을 그대로 불러온다', async () => {
    const sample = generateSample();
    vi.mocked(get).mockResolvedValueOnce({ v: 1, dataset: sample, settings: DEFAULT_SETTINGS });

    await expect(load()).resolves.toEqual({ status: 'ok', dataset: sample, settings: DEFAULT_SETTINGS });
  });

  it('조회가 거부되면 empty를 반환한다', async () => {
    vi.mocked(get).mockRejectedValueOnce(storageError);

    await expect(load()).resolves.toEqual({ status: 'empty' });
  });

  it('조회가 동기적으로 예외를 던지면 empty를 반환한다', async () => {
    vi.mocked(get).mockImplementationOnce(() => {
      throw storageError;
    });

    await expect(load()).resolves.toEqual({ status: 'empty' });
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
