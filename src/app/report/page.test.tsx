// @vitest-environment jsdom

import { render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useData, type DataContextValue } from '@/components/DataProvider';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { generateSample } from '@/lib/sample/generate';
import ReportPage from './page';

vi.mock('@/components/DataProvider');

const dataset = generateSample();
const model = computeDashboard(dataset, DEFAULT_SETTINGS);
const sampleData: DataContextValue = {
  ready: true,
  mode: 'sample',
  dataset,
  settings: DEFAULT_SETTINGS,
  model,
};

beforeEach(() => {
  vi.mocked(useData).mockReturnValue(sampleData);
});

it('샘플 리포트의 결론부터 SKU 상세까지 순서대로 표시한다', () => {
  render(<ReportPage />);

  expect(screen.getByRole('heading', { name: '주간 리포트', level: 1 })).toBeInTheDocument();
  expect(screen.getByText('기준일 2026-11-29 · 직전 완성 주 2026-11-23 ~ 2026-11-29 · 전주 11/16~11/22와 비교')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '엑셀 다운로드' })).toBeInTheDocument();
  expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
    '결론', '① 3줄 요약', '② 결정할 일', '③ KPI (전주 대비)', '④ SKU 상세',
  ]);
  expect(screen.getByText('전주 대비 매출 +23.3%, 순이익 +26.4% · 결정할 일 3건 — 발주 1 · 광고 축소 1 · 쿠팡 미납 1')).toBeInTheDocument();

  const summary = screen.getByRole('heading', { name: '① 3줄 요약' }).closest('section')!;
  expect(within(summary).getByRole('list').tagName).toBe('OL');
  expect(within(summary).getAllByRole('listitem').map((item) => item.textContent)).toEqual(model.summary);

  const decisions = screen.getByRole('heading', { name: '② 결정할 일' }).closest('section')!;
  expect(within(decisions).getByText('3')).toBeInTheDocument();
  expect(within(decisions).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
    '/inventory#sku-OF-LAM20',
    '/sku#sku-AR-PST48',
    '/inventory#po-PO-2026-11-25-PE-GRIP',
  ]);

  const details = screen.getByRole('heading', { name: '④ SKU 상세' }).closest('section')!;
  const [, body] = within(details).getAllByRole('rowgroup');
  expect(within(body).getAllByRole('row')).toHaveLength(12);
  expect(within(details).getByText('합계')).toBeInTheDocument();
});

it('준비되기 전에는 로딩 문구를 표시한다', () => {
  vi.mocked(useData).mockReturnValue({ ...sampleData, ready: false, dataset: null, model: null });
  render(<ReportPage />);

  expect(screen.getByRole('status')).toHaveTextContent('불러오는 중…');
  expect(screen.queryByRole('button', { name: '엑셀 다운로드' })).not.toBeInTheDocument();
});

it('리포트가 없으면 빈 상태와 데이터 경고를 표시하고 엑셀 버튼을 숨긴다', () => {
  const warning = '마진 계산에는 상품 마스터가 필요합니다';
  vi.mocked(useData).mockReturnValue({ ...sampleData, model: { ...model, report: null, warnings: [warning] } });
  render(<ReportPage />);

  expect(screen.getByRole('heading', { name: '완성된 주가 없습니다' })).toBeInTheDocument();
  expect(screen.getByText('월요일부터 일요일까지 판매·광고 데이터가 있는 주가 있어야 계산합니다.')).toBeInTheDocument();
  expect(screen.getByText(warning)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '엑셀 다운로드' })).not.toBeInTheDocument();
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
});
