// @vitest-environment jsdom

import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useData, type DataContextValue } from '@/components/DataProvider';
import { HIGHLIGHT_ROW_CLASS } from '@/components/rowAnchor';
import { skuRowId } from '@/lib/metrics/anchor';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { generateSample } from '@/lib/sample/generate';
import SkuPage from './page';

vi.mock('@/components/DataProvider');

const dataset = generateSample();
const model = computeDashboard(dataset, DEFAULT_SETTINGS);
const sampleData: DataContextValue = {
  ready: true,
  mode: 'sample',
  dataset,
  settings: DEFAULT_SETTINGS,
  model,
  upload: async () => [],
  updateSettings: () => null,
  reset: async () => {},
  storageError: false,
  loadError: false,
  aiComment: null,
  setAiComment: () => {},
};
const loadingData: DataContextValue = { ...sampleData, ready: false, dataset: null, model: null };

beforeEach(() => {
  vi.mocked(useData).mockReturnValue(sampleData);
});

afterEach(() => {
  window.history.replaceState(null, '', window.location.pathname);
});

it('샘플 SKU 12개와 광고 손실 배지 1개, 순이익 안내를 표시한다', () => {
  render(<SkuPage />);

  expect(screen.getByRole('heading', { name: 'SKU 성과', level: 1 })).toBeInTheDocument();
  expect(screen.getByText(
    (_, element) => element?.textContent === '기준일 2026-11-29 · 직전 완성 주 2026-11-23 ~ 2026-11-29 · 전주 11/16~11/22와 비교',
    { selector: 'header p' },
  )).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'SKU 12개 · 매출 높은 순' })).toBeInTheDocument();
  const [skuTable] = screen.getAllByRole('table');
  const [, body] = within(skuTable).getAllByRole('rowgroup');
  expect(within(body).getAllByRole('row')).toHaveLength(12);
  expect(within(body).getAllByText('광고 손실')).toHaveLength(1);
  expect(screen.getByText('순이익은 환불을 차감하기 전 금액입니다. 아마존 수수료는 상품 마스터의 판매 수수료율과 FBA 수수료로 계산합니다.')).toBeInTheDocument();
});

it('샘플 SKU 표 아래에 정산 요약 안내와 정산 행을 표시한다', () => {
  render(<SkuPage />);

  expect(screen.getByRole('heading', { name: '정산 요약' })).toBeInTheDocument();
  expect(screen.getByText('이익 계산에는 쓰지 않습니다')).toBeInTheDocument();
  const [, settlementTable] = screen.getAllByRole('table');
  const [, body] = within(settlementTable).getAllByRole('rowgroup');
  expect(within(body).getAllByRole('row')).toHaveLength(model.settlement.length);
});

it('광고 손실 SKU 해시로 열면 데이터가 준비된 뒤 해당 행을 강조하고 스크롤한다', () => {
  const loss = model.report?.ad_loss[0];
  if (!loss) throw new Error('샘플에 광고 손실 SKU가 필요합니다');
  const id = skuRowId(loss.sku);
  window.history.replaceState(null, '', `#${id}`);
  vi.mocked(useData).mockReturnValue(loadingData);

  const scrollIntoView = vi.fn();
  const originalScroll = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
  Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView });

  try {
    const { rerender } = render(<SkuPage />);
    expect(scrollIntoView).not.toHaveBeenCalled();

    vi.mocked(useData).mockReturnValue(sampleData);
    rerender(<SkuPage />);

    const row = screen.getByText('광고 손실').closest('tr');
    expect(row).toHaveAttribute('id', id);
    expect(row).toHaveClass(HIGHLIGHT_ROW_CLASS);
    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'center' });
    expect(scrollIntoView.mock.contexts[0]).toBe(row);
  } finally {
    if (originalScroll) Object.defineProperty(Element.prototype, 'scrollIntoView', originalScroll);
    else Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  }
});

it('준비되기 전에는 불러오는 중이라고 표시한다', () => {
  vi.mocked(useData).mockReturnValue(loadingData);
  render(<SkuPage />);

  expect(screen.getByRole('status')).toHaveTextContent('불러오는 중…');
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
});

it('리포트가 없으면 빈 상태와 데이터 경고를 표시한다', () => {
  const warning = '마진 계산에는 상품 마스터가 필요합니다';
  vi.mocked(useData).mockReturnValue({
    ...sampleData,
    model: { ...model, report: null, warnings: [warning], settlement: [] },
  });
  render(<SkuPage />);

  const emptyState = screen.getByRole('heading', { name: '완성된 주가 없습니다' });
  expect(emptyState).toBeInTheDocument();
  expect(screen.getByText('월요일부터 일요일까지 판매·광고 데이터가 있는 주가 있어야 계산합니다.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '데이터 화면으로 →' })).toHaveAttribute('href', '/data');
  expect(screen.getByText(warning)).toBeInTheDocument();
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
  const settlementEmptyState = screen.getByText('정산 데이터가 없습니다');
  expect(emptyState.compareDocumentPosition(settlementEmptyState) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it('완성된 주가 없어도 정산 데이터가 있으면 표를 표시한다', () => {
  const settlementOnly = { ...dataset, amazon_sales: [], amazon_ads: [] };
  vi.mocked(useData).mockReturnValue({
    ...sampleData,
    dataset: settlementOnly,
    model: computeDashboard(settlementOnly, DEFAULT_SETTINGS),
  });
  render(<SkuPage />);

  expect(screen.getByRole('heading', { name: '완성된 주가 없습니다' })).toBeInTheDocument();
  const [, body] = within(screen.getByRole('table')).getAllByRole('rowgroup');
  expect(within(body).getAllByRole('row')).toHaveLength(model.settlement.length);
});
