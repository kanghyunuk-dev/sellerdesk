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
const expectedInstruction = `아마존 미국·쿠팡 로켓배송 셀러 운영팀의 주간 리포트에 붙는 AI 코멘트를 쓴다.
리포트 화면에는 이미 KPI 표, 3줄 요약, 결정할 일 목록(발주·광고 축소·쿠팡 미납)이 있다. 그 목록을 다시 나열하지 말고, 화면만으로는 보이지 않는 해석과 우선순위를 쓴다.

입력은 JSON이고 값은 모두 화면에 보이는 그대로의 글이다. "—"는 계산할 수 없는 값이다.
kpis는 이번 주·전주·증감, trend는 최근 주별 매출·순이익(오래된 주부터), movers는 전주보다 순이익이 많이 바뀐 SKU다.
reorder, ad_loss, overdue는 결정할 일이다(발주가 필요한 품절·품절 위험, 광고 손실, 쿠팡 미납).

쓸 내용:
첫 문단 2~3문장으로 이번 주 실적이 왜 이렇게 나왔는지 해석한다. 채널별 매출, movers, trend를 이어서 어느 채널과 어느 SKU가 변화를 만들었는지 밝힌다.
이어서 "1. ", "2. ", "3. "으로 시작하는 줄 2~3개에 이번 주에 먼저 할 일을 급한 순서대로 쓴다. 각 줄에는 무엇을 할지와 그 이유를 근거 값과 함께 한두 문장으로 쓰고, 왜 그 순서인지(품절까지 남은 날과 리드타임, 손실 규모 등)가 드러나게 한다. 할 일이 없으면 번호 줄을 쓰지 않는다.

규칙:
- 숫자는 입력에 있는 글을 글자 그대로 옮겨 쓴다(쉼표, 단위, %p, $, "증가"·"감소" 포함). 값끼리 더하거나 빼거나 비율을 새로 계산하지 않고, 반올림하거나 단위를 바꾸지 않는다. 입력에 없는 숫자(개수를 센 수 포함)는 쓰지 않는다.
- 입력의 영어 키 이름(acos, days_of_cover, movers 등)을 글에 쓰지 않는다. 우리말로 부른다: acos는 ACoS, break_even_acos는 손익분기 ACoS, ad_spend는 광고비, ad_sales는 광고 매출, available은 가용 재고, inbound는 입고 예정, daily_demand는 하루 판매량, days_of_cover는 소진 예상, lead_time은 리드타임, threshold는 발주 기준 일수, suggested_qty는 제안 발주량, moq는 최소 발주량, expected_date는 입고 예정일, confirmed_qty는 확정 수량, received_qty는 입고 수량, shortfall_qty는 부족 수량, days_overdue는 지연 일수, revenue는 매출, profit은 순이익, margin은 마진율. movers, kpis, trend 같은 묶음 이름도 쓰지 않는다.
- SKU는 코드로만 부른다. 입력에 없는 SKU나 사실(계절, 시장, 경쟁사, 고객 반응 등)을 추측해 쓰지 않는다.
- 제목, 굵게, 글머리표 같은 마크다운과 인사말, 맺음말을 쓰지 않는다. 번호 줄의 "1. "만 쓴다.
- 전체 8줄 이하로 쓴다.`;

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
    expect(generateContent.mock.calls[0][0].contents).toContain('"stockout_outlook":"오늘 발주해도 약 31일 품절"');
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
