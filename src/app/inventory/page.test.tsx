// @vitest-environment jsdom

import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useData, type DataContextValue } from '@/components/DataProvider';
import { HIGHLIGHT_ROW_CLASS } from '@/components/rowAnchor';
import { poRowId } from '@/lib/metrics/anchor';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { generateSample } from '@/lib/sample/generate';
import InventoryPage from './page';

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

it('샘플의 설정, 품절 위험 SKU 1개와 쿠팡 미납 1행을 표시한다', () => {
  render(<InventoryPage />);

  expect(screen.getByRole('heading', { name: '재고·발주', level: 1 })).toBeInTheDocument();
  expect(screen.getByText(
    (_, element) => element?.textContent === '기준일 2026-11-29 · 직전 완성 주 2026-11-23 ~ 2026-11-29 · 전주 11/16~11/22와 비교',
    { selector: 'header p' },
  )).toBeInTheDocument();
  const settingsLink = screen.getByRole('link', { name: '데이터 화면' });
  expect(settingsLink).toHaveAttribute('href', '/data');
  expect(settingsLink.closest('p')?.textContent).toBe('안전재고 14일 · 목표 보유일 60일 기준입니다. 설정은 데이터 화면에서 바꿉니다.');
  const reorderHeading = screen.getByRole('heading', { name: '발주 추천' });
  expect(reorderHeading).toBeInTheDocument();
  expect(reorderHeading.nextElementSibling).toHaveTextContent(/^1$/);
  expect(screen.getByRole('heading', { name: '쿠팡 미납' })).toBeInTheDocument();

  const [reorderTable, overdueTable] = screen.getAllByRole('table');
  expect(within(reorderTable).getAllByText('품절 위험')).toHaveLength(1);
  const [, reorderBody] = within(reorderTable).getAllByRole('rowgroup');
  expect(within(reorderBody).getAllByRole('row')).toHaveLength(12);
  const [, overdueBody] = within(overdueTable).getAllByRole('rowgroup');
  expect(within(overdueBody).getAllByRole('row')).toHaveLength(1);
});

it('미납 PO 해시로 열면 데이터가 준비된 뒤 해당 행을 강조하고 스크롤한다', () => {
  const [overdue] = model.overdue;
  const id = poRowId(overdue.po_id);
  window.history.replaceState(null, '', `#${id}`);
  vi.mocked(useData).mockReturnValue(loadingData);

  const scrollIntoView = vi.fn();
  const originalScroll = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
  Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView });

  try {
    const { rerender } = render(<InventoryPage />);
    expect(scrollIntoView).not.toHaveBeenCalled();

    vi.mocked(useData).mockReturnValue(sampleData);
    rerender(<InventoryPage />);

    const row = screen.getByText(overdue.po_id).closest('tr');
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
  render(<InventoryPage />);

  expect(screen.getByRole('status')).toHaveTextContent('불러오는 중…');
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
});

it('완성된 주의 리포트가 없어도 재고와 미납, 데이터 경고를 표시한다', () => {
  const warning = '마진 계산에는 상품 마스터가 필요합니다';
  vi.mocked(useData).mockReturnValue({ ...sampleData, model: { ...model, report: null, warnings: [warning] } });
  render(<InventoryPage />);

  expect(screen.getByRole('heading', { name: '확인이 필요한 데이터' })).toBeInTheDocument();
  expect(screen.getByText(warning)).toBeInTheDocument();
  expect(screen.getAllByRole('table')).toHaveLength(2);
});
