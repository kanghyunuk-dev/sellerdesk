import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { toAiInput } from '@/lib/report/ai';
import { generateSample } from '@/lib/sample/generate';
import { summarize } from '@/services/gemini';
import { POST } from './route';

vi.mock('server-only', () => ({}));
vi.mock('@/services/gemini', () => ({ summarize: vi.fn() }));

const { report } = computeDashboard(generateSample(), DEFAULT_SETTINGS);
if (report === null) throw new Error('샘플 데이터에 주간 리포트가 필요합니다');

const input = toAiInput(report);
const sampleBody = JSON.stringify(input);
const mockSummarize = vi.mocked(summarize);

function request(body = sampleBody): Request {
  return new Request('http://localhost/api/report/comment', {
    method: 'POST',
    body,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function expectInvalidInput(body: string) {
  const response = await POST(request(body));

  expect(response.status).toBe(400);
  expect(await response.json()).toStrictEqual({ error: 'invalid_input' });
  expect(mockSummarize).not.toHaveBeenCalled();
}

async function expectAiUnavailable(response: Response) {
  expect(response.status).toBe(502);
  expect(await response.json()).toStrictEqual({ error: 'ai_unavailable' });
  expect(console.error).toHaveBeenCalledTimes(1);
}

describe('POST /api/report/comment', () => {
  beforeEach(() => {
    mockSummarize.mockReset();
    vi.stubEnv('GEMINI_API_KEY', 'test-key');
    vi.stubEnv('GEMINI_MODEL', 'test-model');
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('요청 시점의 환경변수와 15초 제한을 전달하고 정리한 코멘트를 돌려준다', async () => {
    mockSummarize.mockResolvedValue('**A**\n\n- B');

    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ comment: 'A\n- B' });
    expect(mockSummarize).toHaveBeenCalledExactlyOnceWith(input, {
      apiKey: 'test-key',
      model: 'test-model',
      timeoutMs: 15_000,
    });
  });

  it('전주 데이터와 일부 계산값이 null인 입력도 받는다', async () => {
    const nullableInput = {
      ...input,
      current: { ...input.current, profit_krw: null, margin: null },
      previous: null,
      change: null,
      reorder: [{ ...input.reorder[0], days_of_cover: null, lead_time_days: null, suggested_qty: null }],
      ad_loss: [{ ...input.ad_loss[0], acos: null, break_even_acos: null }],
    };
    mockSummarize.mockResolvedValue('코멘트');

    const response = await POST(request(JSON.stringify(nullableInput)));

    expect(response.status).toBe(200);
    expect(mockSummarize).toHaveBeenCalledExactlyOnceWith(nullableInput, expect.any(Object));
  });

  it('본문이 JSON이 아니면 400을 돌려준다', async () => {
    await expectInvalidInput('invalid JSON');
  });

  it.each([
    ['최상위에 정의되지 않은 키', { extra: true }],
    ['week에 정의되지 않은 키', { week: { ...input.week, extra: true } }],
    ['current에 정의되지 않은 키', { current: { ...input.current, extra: true } }],
    ['previous에 정의되지 않은 키', { previous: { ...input.previous, extra: true } }],
    ['change에 정의되지 않은 키', { change: { ...input.change, extra: true } }],
    ['reorder 행에 상품명', { reorder: [{ ...input.reorder[0], name: '가상 상품' }] }],
    ['ad_loss 행에 상품명', { ad_loss: [{ ...input.ad_loss[0], name: '가상 상품' }] }],
    ['overdue 행에 상품명', { overdue: [{ ...input.overdue[0], name: '가상 상품' }] }],
    ['잘못된 시작일 형식', { week: { ...input.week, start: '2026/11/23' } }],
    ['잘못된 종료일 형식', { week: { ...input.week, end: '2026-11-9' } }],
    ['빈 SKU', { reorder: [{ ...input.reorder[0], sku: '' }] }],
    ['101자 SKU', { reorder: [{ ...input.reorder[0], sku: 'A'.repeat(101) }] }],
    ['필수 숫자에 null', { current: { ...input.current, revenue_krw: null } }],
    ['필수 숫자에 문자열', { current: { ...input.current, revenue_krw: '100' } }],
  ])('%s 값이 들어오면 400을 돌려준다', async (_reason, fields) => {
    await expectInvalidInput(JSON.stringify({ ...input, ...fields }));
  });

  it.each(['reorder', 'ad_loss', 'overdue'] as const)(
    '%s 목록이 11개면 400을 돌려준다',
    async (list) => {
      const rows = Array.from({ length: 11 }, () => input[list][0]);
      await expectInvalidInput(JSON.stringify({ ...input, [list]: rows }));
    },
  );

  it('JSON 해석 후 유한하지 않은 수를 400으로 거부한다', async () => {
    const body = JSON.stringify({ ...input, current: { ...input.current, revenue_krw: 'overflow' } });

    await expectInvalidInput(body.replace('"overflow"', '1e400'));
  });

  it.each([
    ['GEMINI_API_KEY', undefined],
    ['GEMINI_API_KEY', ''],
    ['GEMINI_MODEL', undefined],
    ['GEMINI_MODEL', ''],
  ] as const)('%s 환경변수가 %j이면 Gemini 호출 없이 502를 돌려준다', async (key, value) => {
    vi.stubEnv(key, value);

    await expectAiUnavailable(await POST(request()));
    expect(mockSummarize).not.toHaveBeenCalled();
  });

  it('Gemini 오류를 502로 처리하고 로그에는 실패 종류만 남긴다', async () => {
    mockSummarize.mockRejectedValue(new Error(`SDK 오류 test-key test-model ${sampleBody}`));

    await expectAiUnavailable(await POST(request()));

    expect(console.error).toHaveBeenCalledExactlyOnceWith('[ai-comment]', 'summarize_failed');
  });

  it.each([' \t\n ', '###\n**\n__\n` `'])('정리하면 빈 글이 되는 %j 응답에 502를 돌려준다', async (text) => {
    mockSummarize.mockResolvedValue(text);

    await expectAiUnavailable(await POST(request()));
  });
});
