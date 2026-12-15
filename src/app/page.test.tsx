// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useData, type DataContextValue } from '@/components/DataProvider';
import { formatKrw, formatPercent } from '@/lib/format';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { generateSample } from '@/lib/sample/generate';
import type { TrendPoint } from '@/types';
import Home from './page';

vi.mock('@/components/DataProvider');
const trendChart = vi.hoisted(() => vi.fn<({ points }: { points: TrendPoint[] }) => null>(() => null));
vi.mock('next/dynamic', () => ({ default: () => trendChart }));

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
  trendChart.mockClear();
});

it('샘플 KPI 4개, 3줄 요약과 확인 필요 링크 3건을 표시한다', () => {
  if (model.report === null) throw new Error('샘플 리포트가 필요합니다');
  const { current } = model.report;

  render(<Home />);

  expect(screen.getByRole('heading', { name: '개요', level: 1 })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '주간 리포트 →' })).toHaveAttribute('href', '/report');
  expect(screen.getByText(
    (_, element) => element?.textContent === '기준일 2026-11-29 · 직전 완성 주 2026-11-23 ~ 2026-11-29 · 전주 11/16~11/22와 비교',
    { selector: 'header p' },
  )).toBeInTheDocument();
  for (const [label, value] of [
    ['매출', formatKrw(current.revenue_krw)],
    ['순이익(환불 차감 전)', formatKrw(current.profit_krw)],
    ['마진율', formatPercent(current.margin)],
    ['광고비', formatKrw(current.ad_spend_krw)],
  ]) {
    expect(screen.getByRole('heading', { name: label })).toBeInTheDocument();
    expect(screen.getByText(value)).toBeInTheDocument();
  }
  expect(screen.getByRole('heading', { name: '3줄 요약' })).toBeInTheDocument();
  const summary = screen.getAllByRole('listitem').filter((item) => item.parentElement?.tagName === 'OL');
  expect(summary).toHaveLength(3);
  expect(summary.map((item) => item.textContent)).toEqual(model.summary);

  expect(screen.getByRole('heading', { name: '확인 필요' })).toBeInTheDocument();
  expect(screen.getByText('3')).toBeInTheDocument();
  const links = screen.getAllByRole('link');
  expect(links).toHaveLength(4);
  expect(links.map((link) => link.getAttribute('href'))).toEqual([
    '/report',
    '/inventory#sku-OF-LAM20',
    '/sku#sku-AR-PST48',
    '/inventory#po-PO-2026-11-25-PE-GRIP',
  ]);
});

it('좁은 화면에서 KPI는 2열, 3줄 요약과 확인 필요는 1열로 배치한다', () => {
  render(<Home />);

  const kpiGrid = screen.getByRole('heading', { name: '매출' }).closest('section')?.parentElement;
  const summaryGrid = screen.getByRole('heading', { name: '3줄 요약' }).closest('section')?.parentElement;

  expect(kpiGrid).toHaveClass('grid-cols-2', 'xl:grid-cols-4');
  expect(kpiGrid).not.toHaveClass('md:grid-cols-4');
  expect(summaryGrid).toHaveClass('grid-cols-1', 'md:grid-cols-2');
  expect(screen.getByRole('heading', { name: '확인 필요' }).closest('section')?.parentElement).toBe(summaryGrid);
});

it('같은 요약 문구가 반복되어도 키 경고 없이 모두 표시한다', () => {
  const line = '발주가 필요한 SKU가 없습니다';
  vi.mocked(useData).mockReturnValue({ ...sampleData, model: { ...model, summary: [line, line, '광고 손실이 없습니다'] } });
  const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

  try {
    render(<Home />);

    expect(screen.getAllByText(line)).toHaveLength(2);
    expect(consoleError).not.toHaveBeenCalled();
  } finally {
    consoleError.mockRestore();
  }
});

it('3줄 요약과 확인 필요 아래에 추세 카드를 표시하고 모델의 추세를 넘긴다', () => {
  render(<Home />);

  const headings = screen.getAllByRole('heading', { level: 2 });
  expect(headings.slice(-3)).toEqual([
    screen.getByRole('heading', { name: '3줄 요약' }),
    screen.getByRole('heading', { name: '확인 필요' }),
    screen.getByRole('heading', { name: '주별 매출·순이익' }),
  ]);
  expect(trendChart.mock.calls[0]?.[0].points).toBe(model.trend);
});

it('리포트가 있어도 추세에 표시할 주가 없으면 카드를 표시하지 않는다', () => {
  vi.mocked(useData).mockReturnValue({ ...sampleData, model: { ...model, trend: [] } });
  render(<Home />);

  expect(screen.getByRole('heading', { name: '매출' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: '주별 매출·순이익' })).not.toBeInTheDocument();
  expect(trendChart).not.toHaveBeenCalled();
});

it('준비되기 전에는 불러오는 중이라고 표시한다', () => {
  vi.mocked(useData).mockReturnValue({ ...sampleData, ready: false, dataset: null, model: null });
  render(<Home />);

  expect(screen.getByText('불러오는 중…')).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: '매출' })).not.toBeInTheDocument();
});

it('리포트가 없으면 빈 상태와 데이터 경고를 표시한다', () => {
  const warning = '마진 계산에는 상품 마스터가 필요합니다';
  vi.mocked(useData).mockReturnValue({ ...sampleData, model: { ...model, report: null, trend: [], warnings: [warning] } });
  render(<Home />);

  expect(screen.getByRole('heading', { name: '완성된 주가 없습니다' })).toBeInTheDocument();
  expect(screen.getByText('월요일부터 일요일까지 판매·광고 데이터가 있는 주가 있어야 계산합니다.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '데이터 화면으로 →' })).toHaveAttribute('href', '/data');
  expect(screen.getByRole('link', { name: '주간 리포트 →' })).toHaveAttribute('href', '/report');
  expect(screen.getByText(warning)).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: '매출' })).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: '주별 매출·순이익' })).not.toBeInTheDocument();
});

it('리포트가 없어도 확인 필요 카드에 개수와 근거 링크를 표시한다', () => {
  const actions = model.actions.filter((item) => item.kind !== 'ad_loss');
  vi.mocked(useData).mockReturnValue({ ...sampleData, model: { ...model, report: null, actions } });
  render(<Home />);

  expect(screen.getByRole('heading', { name: '완성된 주가 없습니다' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: '확인 필요' })).toBeInTheDocument();
  expect(screen.getByText('2')).toBeInTheDocument();
  expect(screen.getAllByRole('link', { name: /근거 →/ }).map((link) => link.getAttribute('href'))).toEqual([
    '/inventory#sku-OF-LAM20',
    '/inventory#po-PO-2026-11-25-PE-GRIP',
  ]);
  expect(screen.queryByRole('heading', { name: '3줄 요약' })).not.toBeInTheDocument();
});
