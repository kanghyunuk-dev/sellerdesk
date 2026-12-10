import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { toAiInput } from '@/lib/report/ai';
import { generateSample } from '@/lib/sample/generate';
import { summarize } from '@/services/gemini';
import { maxDuration, POST } from './route';

vi.mock('server-only', () => ({}));
vi.mock('@/services/gemini', () => ({ summarize: vi.fn() }));

const { report, trend } = computeDashboard(generateSample(), DEFAULT_SETTINGS);
if (report === null) throw new Error('샘플 데이터에 주간 리포트가 필요합니다');

const input = toAiInput(report, trend);
const [reorder, adLoss, overdue] = input.actions;
const sampleBody = JSON.stringify(input);
const multibyteBody = JSON.stringify({ ...input, actions: [{ ...reorder, sku: '가'.repeat(100) }] });
const bodyAtLimit = multibyteBody + ' '.repeat(16 * 1024 - new TextEncoder().encode(multibyteBody).length);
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

  it('라우트 함수 실행 시간을 30초로 설정한다', () => {
    expect(maxDuration).toBe(30);
  });

  it('요청 시점의 환경변수와 15초 제한을 전달하고 정리한 코멘트를 돌려준다', async () => {
    const analysis = [
      `쿠팡 매출이 전주 ${input.kpis[2].previous}에서 ${input.kpis[2].current}으로 늘었습니다.`,
      `전체 매출은 ${input.kpis[0].current}입니다.`,
    ];
    if (reorder?.kind !== '발주') throw new Error('샘플 리포트에 발주 할 일이 필요합니다');
    const { sku, days_of_cover, lead_time } = reorder;
    const action = `${sku}은 소진 예상 ${days_of_cover}이 리드타임 ${lead_time}보다 짧으므로 발주를 먼저 검토합니다.`;
    mockSummarize.mockResolvedValue(`  **${analysis.join(' ')}**\r\n\r\n  1. ${action}  `);

    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ comment: [...analysis, `1. ${action}`].join('\n') });
    expect(mockSummarize).toHaveBeenCalledExactlyOnceWith(input, {
      apiKey: 'test-key',
      model: 'test-model',
      timeoutMs: 15_000,
    });
  });

  it('입력에 없는 숫자가 있으면 응답 전문, 입력, 키 없이 숫자만 로그에 남기고 502를 돌려준다', async () => {
    const body = JSON.stringify({ ...input, trend: [], movers: [], actions: [] });
    const comment = '전주 대비 매출이 25% 증가했습니다. test-key';
    mockSummarize.mockResolvedValue(comment);

    await expectAiUnavailable(await POST(request(body)));

    expect(console.error).toHaveBeenCalledExactlyOnceWith('[ai-comment]', 'unknown_number', '25');
    const log = vi.mocked(console.error).mock.calls[0].join(' ');
    expect(log).not.toContain(comment);
    expect(log).not.toContain(body);
    expect(log).not.toContain('test-key');
  });

  it('입력에 없는 숫자가 11개면 출현 순서대로 앞 10개만 로그에 남긴다', async () => {
    const numbers = Array.from({ length: 11 }, (_, index) => String(912_011 - index));
    mockSummarize.mockResolvedValue(numbers.map((number) => `${number}원`).join(', '));

    await expectAiUnavailable(await POST(request()));

    expect(console.error).toHaveBeenCalledExactlyOnceWith('[ai-comment]', 'unknown_number', ...numbers.slice(0, 10));
  });

  it('정리한 글에서 줄 첫 번호와 입력에 있는 SKU 코드에만 숫자가 있으면 200을 돌려준다', async () => {
    const sku = 'SKU-987654';
    const body = JSON.stringify({ ...input, actions: [{ ...reorder, sku }] });
    mockSummarize.mockResolvedValue(`  **1.** **${sku}** 발주를 먼저 검토합니다.  `);

    const response = await POST(request(body));

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ comment: `1. ${sku} 발주를 먼저 검토합니다.` });
  });

  it('전주 데이터와 일부 계산값이 없어 —로 표시한 입력도 받는다', async () => {
    const partialInput = toAiInput({
      ...report,
      current: { ...report.current, profit_krw: null, margin: null },
      previous: null,
      change: null,
      reorder: [{ ...report.reorder[0], status: 'stockout', lead_time_days: null, suggested_qty: null }],
      ad_loss: [{ ...report.ad_loss[0], acos: null, break_even_acos: null }],
    }, trend);
    mockSummarize.mockResolvedValue('코멘트');

    const response = await POST(request(JSON.stringify(partialInput)));

    expect(response.status).toBe(200);
    expect(mockSummarize).toHaveBeenCalledExactlyOnceWith(partialInput, expect.any(Object));
  });

  it('본문이 JSON이 아니면 400을 돌려준다', async () => {
    await expectInvalidInput('invalid JSON');
  });

  it('UTF-8로 정확히 16KB인 정상 본문은 받는다', async () => {
    mockSummarize.mockResolvedValue('코멘트');

    const response = await POST(request(bodyAtLimit));

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ comment: '코멘트' });
    expect(mockSummarize).toHaveBeenCalledTimes(1);
  });

  it('UTF-8로 16KB를 넘는 정상 JSON 본문은 400으로 거부한다', async () => {
    await expectInvalidInput(bodyAtLimit + ' ');
  });

  it.each([
    ['최상위에 정의되지 않은 키', { extra: true }],
    ['kpis 행에 정의되지 않은 키', { kpis: [{ ...input.kpis[0], extra: true }, ...input.kpis.slice(1)] }],
    ['trend 행에 정의되지 않은 키', { trend: [{ ...input.trend[0], extra: true }] }],
    ['movers 행에 상품명', { movers: [{ ...input.movers[0], name: '가상 상품' }] }],
    ['발주 항목에 상품명', { actions: [{ ...reorder, name: '가상 상품' }] }],
    ['광고 축소 항목에 상품명', { actions: [{ ...adLoss, name: '가상 상품' }] }],
    ['쿠팡 미납 항목에 상품명', { actions: [{ ...overdue, name: '가상 상품' }] }],
    ['객체형 주 날짜', { week: report.week }],
    ['kpis 5행', { kpis: input.kpis.slice(0, 5) }],
    ['kpis 7행', { kpis: [...input.kpis, input.kpis[0]] }],
    ['kpis 순서 변경', { kpis: [input.kpis[1], input.kpis[0], ...input.kpis.slice(2)] }],
    ['잘못된 kpis 라벨', { kpis: [{ ...input.kpis[0], label: '총매출' }, ...input.kpis.slice(1)] }],
    ['trend 7개', { trend: [...input.trend, input.trend[0]] }],
    ['빈 SKU', { actions: [{ ...reorder, sku: '' }] }],
    ['101자 SKU', { actions: [{ ...reorder, sku: 'A'.repeat(101) }] }],
    ['31자 값', { kpis: [{ ...input.kpis[0], current: '가'.repeat(31) }, ...input.kpis.slice(1)] }],
    ['null 값', { actions: [{ ...reorder, days_of_cover: null }] }],
    ['숫자 값', { actions: [{ ...overdue, shortfall_qty: 120 }] }],
    ['잘못된 재고 상태', { actions: [{ ...reorder, status: '정상' }] }],
    ['actions 4개', { actions: [reorder, adLoss, overdue, reorder] }],
    ['정의되지 않은 할 일 종류', { actions: [{ ...reorder, kind: '재고 확인' }] }],
    ['발주 항목에 광고 손실액', { actions: [{ ...reorder, ad_loss: '1원' }] }],
    ['이전 최상위 reorder 키', { reorder: [] }],
  ])('%s 값이 들어오면 400을 돌려준다', async (_reason, fields) => {
    await expectInvalidInput(JSON.stringify({ ...input, ...fields }));
  });

  it('movers 목록이 6개면 400을 돌려준다', async () => {
    const movers = Array.from({ length: 6 }, () => input.movers[0]);
    await expectInvalidInput(JSON.stringify({ ...input, movers }));
  });

  it.each([reorder, adLoss, overdue])('$kind 항목만 4개여도 400을 돌려준다', async (action) => {
    const actions = Array.from({ length: 4 }, () => action);
    await expectInvalidInput(JSON.stringify({ ...input, actions }));
  });

  it('JSON 해석 후 유한하지 않은 수를 400으로 거부한다', async () => {
    const body = JSON.stringify({ ...input, kpis: [{ ...input.kpis[0], current: 'overflow' }, ...input.kpis.slice(1)] });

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

  it('Gemini 오류의 이름, 상태, 메시지를 API 키 없이 한 줄에 남긴다', async () => {
    mockSummarize.mockRejectedValue(Object.assign(new Error('model overloaded'), { status: 503 }));

    await expectAiUnavailable(await POST(request()));

    expect(console.error).toHaveBeenCalledExactlyOnceWith(
      '[ai-comment]', 'summarize_failed', 'Error', 503, 'model overloaded',
    );
    expect(vi.mocked(console.error).mock.calls[0].join(' ')).not.toContain('test-key');
  });

  it('오류 메시지의 줄바꿈을 공백으로 바꾸고 300자까지만 남긴다', async () => {
    mockSummarize.mockRejectedValue(new Error(`first\r\n${'x'.repeat(300)}`));

    await expectAiUnavailable(await POST(request()));

    expect(console.error).toHaveBeenCalledExactlyOnceWith(
      '[ai-comment]', 'summarize_failed', 'Error', `first ${'x'.repeat(294)}`,
    );
  });

  it.each([sampleBody, JSON.stringify(sampleBody).slice(1, -1)])(
    'SDK 오류가 요청 내용을 포함하면 실패 종류만 남긴다',
    async (echoedBody) => {
      mockSummarize.mockRejectedValue(new Error(`SDK 오류 ${echoedBody}`));

      await expectAiUnavailable(await POST(request(JSON.stringify(input, null, 2))));

      expect(console.error).toHaveBeenCalledExactlyOnceWith('[ai-comment]', 'summarize_failed');
    },
  );

  it.each([' \t\n ', '###\n**\n__\n` `'])('정리하면 빈 글이 되는 %j 응답에 502를 돌려준다', async (text) => {
    mockSummarize.mockResolvedValue(text);

    await expectAiUnavailable(await POST(request()));
  });
});
