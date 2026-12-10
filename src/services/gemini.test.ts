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
        systemInstruction: expect.any(String),
        abortSignal: expect.any(AbortSignal),
        httpOptions: { timeout: options.timeoutMs },
      },
    });
    const instruction = generateContent.mock.calls[0][0].config?.systemInstruction;
    expect(instruction).toContain('아마존 미국·쿠팡 로켓배송 셀러 운영팀');
    expect(instruction).toContain('전주 대비 비율');
    expect(instruction).toContain('한국어 평문 3~5문장');
    expect(instruction).toContain('이번 주에 먼저 할 일과 그 이유를 우선순위대로');
    expect(instruction).toContain('SKU는 코드로');
    expect(instruction).toContain('다시 쓰거나 새로 계산하지');
    expect(instruction).toContain('SKU 코드 안의 숫자');
    expect(instruction).toContain('입력에 없는 SKU나 사실');
    expect(instruction).toContain('마크다운, 인사말, 맺음말을 쓰지');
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
