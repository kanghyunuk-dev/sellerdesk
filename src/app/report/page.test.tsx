// @vitest-environment jsdom

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DataProvider, useData, type DataContextValue } from '@/components/DataProvider';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { generateSample } from '@/lib/sample/generate';
import { load } from '@/lib/store';
import ReportPage from './page';

vi.mock(import('@/components/DataProvider'), async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, useData: vi.fn(actual.useData) };
});
vi.mock('@/lib/store', () => ({ load: vi.fn(), save: vi.fn(), clear: vi.fn() }));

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

afterEach(() => {
  vi.unstubAllGlobals();
});

it('샘플 리포트의 결론부터 메신저용 글까지 순서대로 표시한다', () => {
  render(<ReportPage />);

  expect(screen.getByRole('heading', { name: '주간 리포트', level: 1 })).toBeInTheDocument();
  expect(screen.getByText(
    (_, element) => element?.textContent === '기준일 2026-11-29 · 직전 완성 주 2026-11-23 ~ 2026-11-29 · 전주 11/16~11/22와 비교',
    { selector: 'header p' },
  )).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '엑셀 다운로드' })).toBeInTheDocument();
  expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
    '결론', '① 3줄 요약', '② 결정할 일', '③ KPI (전주 대비)', '④ SKU 상세', 'AI 코멘트', '메신저용 글',
  ]);

  const headline = within(screen.getByRole('heading', { name: '결론' }).closest('section')!);
  expect(headline.getByText('전주 대비')).toBeInTheDocument();
  const revenueChange = headline.getByText('23.3%', { selector: 'p' });
  expect(revenueChange).toHaveClass('text-emerald-700');
  expect(revenueChange).toHaveTextContent(/^▲ 증가 23\.3%$/);
  expect(headline.getByText('26.4%', { selector: 'p' })).toHaveTextContent(/^▲ 증가 26\.4%$/);
  expect(headline.getByText('3건')).toBeInTheDocument();
  expect(headline.getByText('발주 1')).toBeInTheDocument();
  expect(headline.getByText('광고 축소 1')).toBeInTheDocument();
  expect(headline.getByText('쿠팡 미납 1')).toBeInTheDocument();
  expect(screen.queryByText(model.report!.headline)).toBeNull();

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

  const messenger = screen.getByRole('heading', { name: '메신저용 글' }).closest('section')!;
  const textbox = within(messenger).getByRole<HTMLTextAreaElement>('textbox', { name: '메신저용 글' });
  expect(textbox.value.split('\n')[0]).toBe(model.report!.headline);
  expect(textbox.value).not.toContain('[AI 코멘트');
});

it('상품명을 붙인 AI 코멘트를 메신저용 글에 함께 표시한다', async () => {
  const user = userEvent.setup();
  const comment = '원인 해석.\n1. OF-LAM20은 발주한다.';
  vi.mocked(useData).mockReset();
  vi.mocked(load).mockResolvedValue({ status: 'empty' });
  const fetchComment = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ comment }));
  vi.stubGlobal('fetch', fetchComment);
  render(<DataProvider><ReportPage /></DataProvider>);

  const generateButton = await screen.findByRole('button', { name: 'AI 코멘트 생성' });
  const textbox = screen.getByRole<HTMLTextAreaElement>('textbox', { name: '메신저용 글' });
  expect(textbox.value).not.toContain('[AI 코멘트');

  await user.click(generateButton);

  const input = JSON.parse(String(fetchComment.mock.calls[0][1]?.body));
  expect(input.trend).toHaveLength(6);
  expect(input.trend.at(-1).week).toBe('11/23~11/29');
  expect(await screen.findByText('AI 생성 · 수치는 위 표 기준')).toBeInTheDocument();
  const commentWithName = '원인 해석.\n1. OF-LAM20(코팅 시트 20매)은 발주한다.';
  expect(textbox.value).toContain(`[AI 코멘트 (AI 생성 · 수치는 위 목록 기준)]\n${commentWithName}`);
});

it('준비되기 전에는 로딩 문구를 표시한다', () => {
  vi.mocked(useData).mockReturnValue({ ...sampleData, ready: false, dataset: null, model: null });
  render(<ReportPage />);

  expect(screen.getByRole('status')).toHaveTextContent('불러오는 중…');
  expect(screen.queryByRole('button', { name: '엑셀 다운로드' })).not.toBeInTheDocument();
});

it('리포트가 없으면 빈 상태와 데이터 경고만 표시한다', () => {
  const warning = '마진 계산에는 상품 마스터가 필요합니다';
  vi.mocked(useData).mockReturnValue({ ...sampleData, model: { ...model, report: null, warnings: [warning] } });
  render(<ReportPage />);

  expect(screen.getByRole('heading', { name: '완성된 주가 없습니다' })).toBeInTheDocument();
  expect(screen.getByText('월요일부터 일요일까지 판매·광고 데이터가 있는 주가 있어야 계산합니다.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '데이터 화면으로 →' })).toHaveAttribute('href', '/data');
  expect(screen.getByText(warning)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '엑셀 다운로드' })).not.toBeInTheDocument();
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'AI 코멘트' })).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: '메신저용 글' })).not.toBeInTheDocument();
});
