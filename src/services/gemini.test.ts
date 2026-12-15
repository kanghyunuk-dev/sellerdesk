import { readFileSync } from 'node:fs';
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
const dataSpec = readFileSync(new URL('../../docs/DATA_SPEC.md', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const expectedInstruction = /^### AI에게 주는 지시[^\n]*\n[\s\S]*?^```text\n([\s\S]+?)\n^```$/m.exec(dataSpec)?.[1];
if (!expectedInstruction) throw new Error('DATA_SPEC에 AI에게 주는 지시 원문이 필요합니다');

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
    expect(contents).toContain('"stockout_outlook":"입고 예정 재고가 제때 들어오고 바로 발주해도 약 31일간 품절"');
    for (const phrase of [
      '되풀이되는 흐름',
      '번호 다음에는 SKU 코드',
      '"니다."로 끝낸다',
      '5백만 원대',
      'stockout_outlook은 프로그램이 계산한 품절 전망',
      'coupang_weeks는 trend에서 쿠팡 매출이 있었던 주의 수',
      '전주 데이터가 없어 전주와 비교할 수 없습니다.',
      '지금 품절 상태입니다.',
      '리드타임이 없어 입고 시점을 알 수 없습니다.',
      'ACoS ○%가 손익분기 ACoS ○%보다 높습니다.',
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
