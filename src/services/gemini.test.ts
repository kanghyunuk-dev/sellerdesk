import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GenerateContentParameters, GoogleGenAIOptions } from '@google/genai';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { toAiInput } from '@/lib/report/ai';
import { generateSample } from '@/lib/sample/generate';
import { summarize } from './gemini';

vi.mock('server-only', () => ({}));

const { initializeClient, generateContent } = vi.hoisted(() => ({
  initializeClient: vi.fn<(options: GoogleGenAIOptions) => void>(),
  generateContent: vi.fn<(params: GenerateContentParameters) => Promise<{ text?: string }>>(),
}));

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent };

    constructor(options: GoogleGenAIOptions) {
      initializeClient(options);
    }
  },
}));

const { report, trend } = computeDashboard(generateSample(), DEFAULT_SETTINGS);
if (report === null) throw new Error('샘플 데이터에 주간 리포트가 필요합니다');

const input = toAiInput(report, trend);
const options = { apiKey: 'test-key', model: 'test-model', timeoutMs: 1_500 };
const expectedInstruction = `아마존 미국·쿠팡 로켓배송 셀러 운영팀이 매주 보는 리포트에 붙는 AI 코멘트를 쓴다.
화면에는 이미 KPI 표, 3줄 요약, 결정할 일 목록이 있다. 표의 숫자를 다시 나열하지 말고, 화면만 봐서는 알기 어려운 해석과 할 일이 급한 이유를 쓴다.

입력은 JSON이고 값은 모두 화면에 보이는 그대로의 글이다. "—"는 계산할 수 없는 값이다.
- kpis: 이번 주·전주 값과 증감.
- trend: 최근 주별 매출(아마존·쿠팡 나눠서)과 순이익, 오래된 주부터.
- movers: 전주보다 순이익이 많이 바뀐 SKU 몇 개(전체 SKU가 아니다). amazon_profit_change와 coupang_profit_change는 그 변화가 어느 채널에서 왔는지 보여 준다.
- actions: 이번 주에 가장 급한 할 일(최대 3개). 이미 급한 순서로 정렬되어 있다. kind는 발주, 광고 축소, 쿠팡 미납이다. stockout_outlook은 프로그램이 계산한 품절 전망이다. ad_loss는 광고 매출에서 이번 주에 잃은 금액이다.

쓸 내용:
1. 해석 2~3문장. 결론부터 쓴다.
- 먼저 trend의 채널별 매출을 보고 이번 주 변화가 되풀이되는 흐름인지 판단한다. 쿠팡 매출은 쿠팡 물류센터에 입고된 주에만 잡혀서, 입고 간격에 따라 매출이 오르내린다. 되풀이되는 흐름이면 그렇다고 쓰고, 새로 생긴 매출이나 성장·급감처럼 쓰지 않는다.
- 다음으로 movers에서 이번 주에만 달라진 점을 찾는다. 쿠팡 입고 때문에만 바뀐 SKU는 코드를 나열하지 말고 "여러 상품"처럼 묶어 말한다. 해석 부분에 쓰는 SKU 코드는 2개 이하로 한다. 아마존 쪽에서 크게 달라진 SKU가 있으면, 입력에서 원인이 보일 때만(예: 매출은 그대로인데 광고비가 늘었다) 그 값과 함께 쓴다.
2. 번호 줄. actions를 주어진 순서대로 "1. ", "2. ", "3. "으로 시작하는 줄에 하나씩 쓴다. actions 개수만큼만 쓰고 순서를 바꾸지 않는다.
- 프로그램이 번호 뒤에 SKU와 할 일(예: "<SKU> <수량>개 발주 —")을 붙인다. 그러므로 번호 다음에는 SKU 코드, 주어("상품은"), 할 일을 쓰지 말고 이 일이 지금 급한 이유만 쓴다.
- 이유는 "~니다."로 끝나는 완전한 문장 한두 개로 쓰고, 근거 값은 한두 개만 쓴다. 명사나 숫자로 끝내지 않는다. 예: "1. 오늘 발주해도 약 ○일 품절이 예상됩니다." 발주는 stockout_outlook을 그대로 옮겨 쓴다("오늘 발주하면 품절 전 입고"이면 "오늘 발주하면 품절 전에 입고됩니다."). 광고 축소는 ad_loss와 ACoS를 쓴다. 쿠팡 미납은 부족 수량과 지연 일수를 쓴다.
- actions가 비면 번호 줄을 쓰지 않는다.

말투와 문장:
- 존댓말로 쓴다. 모든 문장은 "~했습니다.", "~입니다.", "~예상됩니다."처럼 "니다."로 끝낸다.
- 한 문장에는 한 가지 내용만 담고 짧게 쓴다. "~했고", "~하며", "~하므로"로 여러 내용을 길게 잇지 않는다.

정확성:
- 숫자는 입력에 있는 글을 글자 그대로 옮겨 쓴다(쉼표, 단위, %p, $, "약", "증가"·"감소" 포함). 값끼리 더하거나 빼거나 비율을 새로 계산하지 않고, 반올림하거나 단위를 바꾸지 않는다. 입력에 없는 숫자(개수를 센 수 포함)는 쓰지 않는다.
- 금액이나 수량을 "5백만 원대"처럼 줄이거나 어림해 쓰지 않는다.
- 입력에서 확인할 수 없는 원인, 사실, 할 일(계절, 시장, 경쟁사, 고객 반응, 담당자나 센터에 문의하기 등)을 쓰지 않는다.
- stockout_outlook이 "오늘 발주해도 … 품절"이면, 발주로 품절을 막거나 예방할 수 있다고 쓰지 않는다.
- "모든", "모두", "전부"처럼 입력 전체를 단정하는 말을 쓰지 않는다.
- 입력의 영어 키 이름을 글에 쓰지 않는다. 우리말로 부른다: acos는 ACoS, break_even_acos는 손익분기 ACoS, ad_spend는 광고비, prev_ad_spend는 전주 광고비, ad_loss는 광고 손실, available은 가용 재고, inbound는 입고 예정, daily_demand는 하루 판매량, days_of_cover는 소진 예상, lead_time은 리드타임, suggested_qty는 제안 발주량, expected_date는 입고 예정일, confirmed_qty는 확정 수량, received_qty는 입고 수량, shortfall_qty는 부족 수량, days_overdue는 지연 일수, revenue는 매출, revenue_change는 매출 증감, amazon_revenue는 아마존 매출, coupang_revenue는 쿠팡 매출, profit은 순이익, margin은 마진율. movers, kpis, trend, actions, stockout_outlook 같은 이름도 쓰지 않는다.
- SKU는 코드로만 부르고 앞뒤에 "SKU"를 붙이지 않는다.
- 제목, 굵게, 글머리표 같은 마크다운과 인사말, 맺음말을 쓰지 않는다. 번호 줄의 "1. "만 쓴다.
- 전체 6줄 이하로 쓴다.`;

describe('summarize', () => {
  beforeEach(() => {
    initializeClient.mockClear();
    generateContent.mockReset();
  });

  it('지정한 키로 클라이언트를 만들고 집계 입력과 시스템 지시, 시간 제한을 한 번 전달한다', async () => {
    generateContent.mockResolvedValue({ text: '품절 위험 SKU부터 확인하세요.' });

    await summarize(input, options);

    expect(initializeClient).toHaveBeenCalledExactlyOnceWith({ apiKey: options.apiKey });
    expect(generateContent).toHaveBeenCalledExactlyOnceWith({
      model: options.model,
      contents: JSON.stringify(input),
      config: {
        systemInstruction: expectedInstruction,
        abortSignal: expect.any(AbortSignal),
        httpOptions: { timeout: options.timeoutMs },
      },
    });
    const { config, contents } = generateContent.mock.calls[0][0];
    expect(contents).toContain('"stockout_outlook":"오늘 발주해도 약 31일 품절"');
    for (const phrase of [
      '되풀이되는 흐름',
      '번호 다음에는 SKU 코드',
      '"니다."로 끝낸다',
      '5백만 원대',
      'stockout_outlook은 프로그램이 계산한 품절 전망',
    ]) {
      expect(config?.systemInstruction).toContain(phrase);
    }
    expect(config?.systemInstruction).not.toMatch(/OF-LAM20|1,468/);
  });

  it('응답 글의 공백과 줄바꿈을 그대로 돌려준다', async () => {
    const text = '  OF-LAM20을 먼저 발주하세요.\n광고를 점검하세요.  ';
    generateContent.mockResolvedValue({ text });

    await expect(summarize(input, options)).resolves.toBe(text);
  });

  it.each([undefined, ' \n\t '])('응답 글이 %j이면 오류를 던진다', async (text) => {
    generateContent.mockResolvedValue({ text });

    await expect(summarize(input, options)).rejects.toThrow();
  });

  it('SDK의 오류를 그대로 전달한다', async () => {
    const error = new Error('SDK 오류');
    generateContent.mockRejectedValue(error);

    await expect(summarize(input, options)).rejects.toBe(error);
  });
});
