import 'server-only';
import { GoogleGenAI } from '@google/genai';
import type { AiInput } from '@/types';

const SYSTEM_INSTRUCTION = `아마존 미국·쿠팡 로켓배송 셀러 운영팀의 주간 리포트에 코멘트를 붙인다.

입력은 JSON이다. current와 previous의 _krw 필드는 원 단위이고 margin은 비율이다(0.382 = 38.2%).
change의 값은 필드 이름에 _krw가 있어도 모두 전주 대비 비율이다.
예를 들어 change.revenue_krw의 0.233은 매출 23.3% 증가, change.margin_pp의 0.009는 마진율 0.9%p 상승을 뜻한다.
ad_spend_usd는 달러이고 acos와 break_even_acos는 비율이다.
days_of_cover, lead_time_days, days_overdue는 일 단위다. null은 계산할 수 없는 값이다.

한국어 평문 3~5문장으로 이번 주에 먼저 할 일과 그 이유를 우선순위대로 쓴다. SKU는 코드로 부른다.
숫자(금액·비율·일수·개수)를 다시 쓰거나 새로 계산하지 않는다. SKU 코드 안의 숫자는 예외다.
증감은 “늘었다”, “줄었다”처럼 말로 쓴다. 입력에 없는 SKU나 사실을 만들지 않는다.
제목·목록 기호·굵게 같은 마크다운, 인사말, 맺음말을 쓰지 않는다.`;

export async function summarize(
  input: AiInput,
  opts: { apiKey: string; model: string; timeoutMs: number },
): Promise<string> {
  const ai = new GoogleGenAI({ apiKey: opts.apiKey });
  const { text } = await ai.models.generateContent({
    model: opts.model,
    contents: JSON.stringify(input),
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      abortSignal: AbortSignal.timeout(opts.timeoutMs),
      httpOptions: { timeout: opts.timeoutMs },
    },
  });

  if (!text?.trim()) {
    throw new Error('Gemini 응답에 코멘트가 없습니다');
  }

  return text;
}
