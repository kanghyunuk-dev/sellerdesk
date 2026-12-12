// @vitest-environment jsdom

import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { toAiInput } from '@/lib/report/ai';
import { generateSample } from '@/lib/sample/generate';
import { load } from '@/lib/store';
import { AiCommentCard } from './AiCommentCard';
import { DataProvider, useData } from './DataProvider';

vi.mock('@/lib/store', () => ({ load: vi.fn(), save: vi.fn(), clear: vi.fn() }));

const fetchComment = vi.fn<typeof fetch>();
const { report: sampleReport, trend: sampleTrend } = computeDashboard(generateSample(), DEFAULT_SETTINGS);
if (sampleReport === null) throw new Error('샘플 리포트가 필요합니다');

beforeEach(() => {
  vi.mocked(load).mockResolvedValue({ status: 'empty' });
  fetchComment.mockReset();
  vi.stubGlobal('fetch', fetchComment);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function SampleCard() {
  const { model, settings, updateSettings } = useData();
  if (!model?.report) return null;

  return (
    <>
      <button type="button" onClick={() => updateSettings({ ...settings, fx_krw_per_usd: 2_000 })}>
        환율 변경
      </button>
      <AiCommentCard report={model.report} trend={model.trend} />
    </>
  );
}

async function renderSampleCard() {
  render(<DataProvider><SampleCard /></DataProvider>);
  return screen.findByRole('button', { name: 'AI 코멘트 생성' });
}

it('요청 전에는 생성 버튼과 전송 고지를 표시한다', async () => {
  expect(await renderSampleCard()).toBeEnabled();
  expect(screen.getByText('집계 수치만 Google Gemini로 전송됩니다')).toBeInTheDocument();
  expect(screen.queryByText('AI 생성 · 수치는 위 표 기준')).not.toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(fetchComment).not.toHaveBeenCalled();
});

it('집계 수치와 SKU를 보내고 여러 줄 코멘트의 SKU 뒤에 상품명을 표시한다', async () => {
  const user = userEvent.setup();
  const response = Promise.withResolvers<Response>();
  fetchComment.mockReturnValueOnce(response.promise);
  const timeout = vi.spyOn(AbortSignal, 'timeout');

  await user.click(await renderSampleCard());

  const loadingButton = screen.getByRole('button', { name: '만드는 중…' });
  expect(loadingButton).toBeDisabled();
  expect(loadingButton).toHaveAttribute('aria-busy', 'true');
  expect(screen.getByRole('status')).toHaveTextContent('만드는 중…');
  expect(timeout).toHaveBeenCalledExactlyOnceWith(35_000);
  expect(fetchComment).toHaveBeenCalledExactlyOnceWith('/api/report/comment', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(toAiInput(sampleReport, sampleTrend)),
    signal: timeout.mock.results[0].value,
  });
  const input = JSON.parse(String(fetchComment.mock.calls[0][1]?.body));
  expect(input.trend.at(-1)).toMatchObject({
    week: '11/23~11/29', revenue: '24,825,330원', amazon_revenue: '20,116,530원', coupang_revenue: '4,708,800원',
  });
  expect(input.actions.map(({ kind }: { kind: string }) => kind)).toEqual(['발주', '광고 축소', '쿠팡 미납']);
  expect(fetchComment.mock.calls[0][1]?.body).not.toContain('코팅 시트');

  const comment = '원인 해석.\n1. OF-LAM20은 발주한다.';
  await act(async () => response.resolve(Response.json({ comment })));

  const displayed = screen.getByText('원인 해석. 1. OF-LAM20(코팅 시트 20매)은 발주한다.');
  expect(displayed.textContent).toBe('원인 해석.\n1. OF-LAM20(코팅 시트 20매)은 발주한다.');
  expect(displayed).toHaveClass('whitespace-pre-line');
  expect(screen.getByText('집계 수치만 Google Gemini로 전송됩니다')).toBeInTheDocument();
  expect(screen.getByText('AI 생성 · 수치는 위 표 기준')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'AI 코멘트 생성' })).toBeEnabled();
});

it('502 오류를 표시하고 재시도 성공 후에는 오류를 지운다', async () => {
  const user = userEvent.setup();
  fetchComment
    .mockResolvedValueOnce(Response.json({ error: 'ai_unavailable' }, { status: 502 }))
    .mockResolvedValueOnce(Response.json({ comment: '발주를 먼저 검토하세요.' }));

  await user.click(await renderSampleCard());
  expect(await screen.findByRole('alert')).toHaveTextContent('AI 코멘트를 만들지 못했습니다');
  expect(screen.getByText('집계 수치만 Google Gemini로 전송됩니다')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: '다시 시도' }));
  expect(await screen.findByText('발주를 먼저 검토하세요.')).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it.each([
  new TypeError('네트워크 오류'),
  new DOMException('요청 시간 초과', 'TimeoutError'),
])('$name 요청 실패를 표시한다', async (error) => {
  const user = userEvent.setup();
  fetchComment.mockRejectedValueOnce(error);

  await user.click(await renderSampleCard());

  expect(await screen.findByRole('alert')).toHaveTextContent('AI 코멘트를 만들지 못했습니다');
  expect(screen.getByRole('button', { name: '다시 시도' })).toBeEnabled();
});

it.each([
  ['JSON 오류', () => new Response('{')],
  ['코멘트 누락', () => Response.json({})],
  ['문자열이 아닌 코멘트', () => Response.json({ comment: 1 })],
  ['공백 코멘트', () => Response.json({ comment: ' \n ' })],
  ['200이 아닌 성공 코드', () => Response.json({ comment: '코멘트' }, { status: 201 })],
] as const)('%s 응답이면 다시 시도할 수 있다', async (_, makeResponse) => {
  const user = userEvent.setup();
  fetchComment.mockResolvedValueOnce(makeResponse());

  await user.click(await renderSampleCard());

  expect(await screen.findByRole('alert')).toHaveTextContent('AI 코멘트를 만들지 못했습니다');
  expect(screen.queryByText('AI 생성 · 수치는 위 표 기준')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: '다시 시도' })).toBeEnabled();
});

it('새 코멘트 생성에 실패하면 이전 코멘트를 유지하고 환율 변경 후에는 지운다', async () => {
  const user = userEvent.setup();
  const comment = '발주를 먼저 검토하세요.';
  fetchComment
    .mockResolvedValueOnce(Response.json({ comment }))
    .mockResolvedValueOnce(Response.json({ error: 'ai_unavailable' }, { status: 502 }));

  await user.click(await renderSampleCard());
  expect(await screen.findByText(comment)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'AI 코멘트 생성' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('AI 코멘트를 만들지 못했습니다');
  expect(screen.getByText(comment)).toBeInTheDocument();
  expect(screen.getByText('AI 생성 · 수치는 위 표 기준')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: '환율 변경' }));
  expect(screen.getByRole('button', { name: 'AI 코멘트 생성' })).toBeEnabled();
  expect(screen.queryByText(comment)).not.toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it.each([200, 502])('리포트가 바뀐 뒤 도착한 %i 응답은 버린다', async (status) => {
  const user = userEvent.setup();
  const response = Promise.withResolvers<Response>();
  const comment = '이전 리포트 코멘트';
  fetchComment.mockReturnValueOnce(response.promise);

  await user.click(await renderSampleCard());
  await user.click(screen.getByRole('button', { name: '환율 변경' }));
  expect(screen.getByRole('button', { name: 'AI 코멘트 생성' })).toBeEnabled();

  await act(async () => response.resolve(Response.json({ comment }, { status })));

  expect(screen.getByRole('button', { name: 'AI 코멘트 생성' })).toBeEnabled();
  expect(screen.queryByText(comment)).not.toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('이전 리포트의 성공 응답이 새 리포트의 로딩 상태를 바꾸지 않는다', async () => {
  const user = userEvent.setup();
  const oldResponse = Promise.withResolvers<Response>();
  const newResponse = Promise.withResolvers<Response>();
  fetchComment.mockReturnValueOnce(oldResponse.promise).mockReturnValueOnce(newResponse.promise);

  await user.click(await renderSampleCard());
  await user.click(screen.getByRole('button', { name: '환율 변경' }));
  await user.click(screen.getByRole('button', { name: 'AI 코멘트 생성' }));
  await act(async () => oldResponse.resolve(Response.json({ comment: '이전 리포트 코멘트' })));

  expect(screen.getByRole('button', { name: '만드는 중…' })).toBeDisabled();
  expect(screen.queryByText('이전 리포트 코멘트')).not.toBeInTheDocument();

  await act(async () => newResponse.resolve(Response.json({ comment: '새 리포트 코멘트' })));
  expect(screen.getByText('새 리포트 코멘트')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'AI 코멘트 생성' })).toBeEnabled();
});
