// @vitest-environment jsdom

import { render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useData, type DataContextValue } from '@/components/DataProvider';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { generateSample } from '@/lib/sample/generate';
import DataPage from './page';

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

beforeEach(() => {
  vi.mocked(useData).mockReturnValue(sampleData);
});

it.each([
  { ready: false, model },
  { ready: true, model: null },
])('준비되지 않았거나 모델이 없으면 불러오는 중 문구만 표시한다', (state) => {
  vi.mocked(useData).mockReturnValue({ ...sampleData, ...state });
  const { container } = render(<DataPage />);

  const status = screen.getByRole('status');
  expect(status).toHaveTextContent(/^불러오는 중…$/);
  expect(Array.from(container.children)).toEqual([status]);
});

it('샘플 모드에서 제목, 업로드 안내, 보유 데이터 현황, 설정을 순서대로 표시한다', () => {
  render(<DataPage />);

  const title = screen.getByRole('heading', { name: '데이터', level: 1 });
  const upload = screen.getByText(/^표준 양식 CSV를 여러 개 한 번에 올릴 수 있습니다\./);
  const coverage = screen.getByRole('heading', { name: '보유 데이터 현황', level: 2 });
  const settings = screen.getByRole('heading', { name: '설정', level: 2 });
  expect(title.compareDocumentPosition(upload) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(upload.compareDocumentPosition(coverage) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(coverage.compareDocumentPosition(settings) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

  expect(screen.getByText(
    (_, element) => element?.textContent === '기준일 2026-11-29 · 직전 완성 주 2026-11-23 ~ 2026-11-29 · 전주 11/16~11/22와 비교',
    { selector: 'header p' },
  )).toBeInTheDocument();
  const products = within(screen.getByRole('table')).getByRole('row', { name: /상품 마스터/ });
  expect(within(products).getByRole('cell', { name: '12' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '내 데이터 지우기' })).not.toBeInTheDocument();
  const primaryButtons = screen.getAllByRole('button').filter((button) => button.classList.contains('bg-blue-700'));
  expect(primaryButtons).toEqual([screen.getByRole('button', { name: '파일 선택' })]);
});

it('내 데이터 모드에서는 설정 카드 뒤에 내 데이터 지우기 버튼을 표시한다', () => {
  vi.mocked(useData).mockReturnValue({ ...sampleData, mode: 'user' });
  render(<DataPage />);

  const settings = screen.getByRole('heading', { name: '설정', level: 2 }).closest('section');
  const reset = screen.getByRole('button', { name: '내 데이터 지우기' });
  expect(settings?.nextElementSibling).toContainElement(reset);
});
