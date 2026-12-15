import { z } from 'zod';
import { actionLinesMatch, cleanComment, findUnknownNumbers, withActionHeads } from '@/lib/report/ai';
import { summarize } from '@/services/gemini';
import type { AiInput } from '@/types';

export const maxDuration = 30;

const MAX_BODY_BYTES = 16 * 1024;
const MAX_AI_MOVERS = 5;
const MAX_AI_ACTIONS = 3;
const LOG_LINE_BREAKS = /[\r\n\u0085\u2028\u2029\v\f]+/g;
const VALUE_SHAPE = /^(—|변화 없음|1일 미만|전주 데이터 없음|리드타임 없음|지금 품절|바로 발주하면 품절 전 입고|입고 예정 재고가 제때 오면 품절 전 입고|최근 \d주 중 \d주|(입고 예정 재고가 제때 들어오고 )?바로 발주해도 약 \d{1,3}(,\d{3})*일간 품절|\d{1,2}\/\d{1,2}(~\d{1,2}\/\d{1,2})?|-?\$?\d{1,3}(,\d{3})*(\.\d+)?(원|%p|%|일)?( (증가|감소|상승|하락))?)$/;
const valueText = z.string().max(40).regex(VALUE_SHAPE);
const sku = z.string().min(1).max(100);

function kpi(label: AiInput['kpis'][number]['label']) {
  return z.object({ label: z.literal(label), current: valueText, previous: valueText, change: valueText }).strict();
}

const aiInputSchema: z.ZodType<AiInput> = z.object({
  week: valueText,
  prev_week: valueText,
  kpis: z.tuple([kpi('매출'), kpi('아마존 매출'), kpi('쿠팡 매출'), kpi('순이익'), kpi('마진율'), kpi('광고비')]),
  trend: z.array(z.object({
    week: valueText,
    revenue: valueText,
    amazon_revenue: valueText,
    coupang_revenue: valueText,
    profit: valueText,
  }).strict()).max(6),
  movers: z.array(z.object({
    sku,
    profit_change: valueText,
    revenue: valueText,
    prev_revenue: valueText,
    revenue_change: valueText,
    profit: valueText,
    prev_profit: valueText,
    margin: valueText,
    prev_margin: valueText,
    amazon_revenue: valueText,
    coupang_revenue: valueText,
    ad_spend: valueText,
    prev_ad_spend: valueText,
    acos: valueText,
    break_even_acos: valueText,
    amazon_profit_change: valueText,
    coupang_profit_change: valueText,
  }).strict()).max(MAX_AI_MOVERS),
  actions: z.array(z.discriminatedUnion('kind', [
    z.object({
      kind: z.literal('발주'),
      sku,
      status: z.enum(['품절', '품절 위험']),
      available: valueText,
      inbound: valueText,
      daily_demand: valueText,
      days_of_cover: valueText,
      lead_time: valueText,
      suggested_qty: valueText,
      stockout_outlook: valueText,
    }).strict(),
    z.object({
      kind: z.literal('광고 축소'),
      sku,
      acos: valueText,
      break_even_acos: valueText,
      ad_spend: valueText,
      prev_ad_spend: valueText,
      ad_loss: valueText,
      revenue_change: valueText,
      margin: valueText,
    }).strict(),
    z.object({
      kind: z.literal('쿠팡 미납'),
      sku,
      expected_date: valueText,
      confirmed_qty: valueText,
      received_qty: valueText,
      shortfall_qty: valueText,
      days_overdue: valueText,
    }).strict(),
  ])).max(MAX_AI_ACTIONS),
  coupang_weeks: valueText,
}).strict();

function summarizeErrorDetails(
  error: unknown,
  status: number | undefined,
  sensitiveValues: readonly string[],
): (string | number)[] {
  if (!(error instanceof Error)) return [];

  const { name, message } = error;
  // SDK 오류가 요청 내용을 JSON 문자열 안에 담아 돌려줄 수도 있다.
  const sensitiveTexts = sensitiveValues.flatMap((value) => [value, JSON.stringify(value).slice(1, -1)]);
  if (sensitiveTexts.some((value) => name.includes(value) || message.includes(value))) return [];

  const logName = name.replace(LOG_LINE_BREAKS, ' ');
  const logMessage = message.replace(LOG_LINE_BREAKS, ' ').slice(0, 300);
  return status === undefined ? [logName, logMessage] : [logName, status, logMessage];
}

type CommentAttempt = { comment: string } | {
  reason: 'summarize_failed' | 'empty_comment' | 'unknown_number' | 'action_mismatch';
  retryable: boolean;
  details?: (string | number)[];
};

async function attemptComment(
  input: AiInput,
  options: Parameters<typeof summarize>[1],
  sensitiveValues: readonly string[],
): Promise<CommentAttempt> {
  let text: string;
  try {
    text = await summarize(input, options);
  } catch (error) {
    const status = typeof error === 'object' && error !== null && 'status' in error && typeof error.status === 'number'
      ? error.status
      : undefined;
    return {
      reason: 'summarize_failed',
      retryable: status === undefined || status >= 500,
      details: summarizeErrorDetails(error, status, sensitiveValues),
    };
  }

  const comment = cleanComment(text);
  if (!comment) return { reason: 'empty_comment', retryable: true };

  const unknownNumbers = findUnknownNumbers(comment, input);
  if (unknownNumbers.length > 0) {
    return { reason: 'unknown_number', retryable: true, details: unknownNumbers.slice(0, 10) };
  }
  if (!actionLinesMatch(comment, input)) return { reason: 'action_mismatch', retryable: true };

  return { comment: withActionHeads(comment, input.actions) };
}

function aiUnavailable(reason?: 'missing_api_key' | 'missing_model'): Response {
  if (reason) console.error('[ai-comment]', reason);
  return Response.json({ error: 'ai_unavailable' }, { status: 502 });
}

export async function POST(request: Request): Promise<Response> {
  const receivedAt = Date.now();
  let requestBody: string;
  let body: unknown;
  try {
    requestBody = await request.text();
    if (new TextEncoder().encode(requestBody).length > MAX_BODY_BYTES) {
      return Response.json({ error: 'invalid_input' }, { status: 400 });
    }
    body = JSON.parse(requestBody);
  } catch {
    return Response.json({ error: 'invalid_input' }, { status: 400 });
  }

  const input = aiInputSchema.safeParse(body);
  if (!input.success) {
    return Response.json({ error: 'invalid_input' }, { status: 400 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;
  if (!apiKey) return aiUnavailable('missing_api_key');
  if (!model) return aiUnavailable('missing_model');

  const sensitiveValues = [apiKey, requestBody, JSON.stringify(body), JSON.stringify(input.data)];
  let timeoutMs = 12_000;

  for (const attempt of [1, 2]) {
    const result = await attemptComment(input.data, { apiKey, model, timeoutMs }, sensitiveValues);
    if ('comment' in result) return Response.json(result);

    console.error('[ai-comment]', result.reason, `attempt=${attempt}`, ...(result.details ?? []));
    if (attempt === 2 || !result.retryable) break;

    const remainingMs = 27_000 - (Date.now() - receivedAt);
    if (remainingMs < 5_000) break;
    timeoutMs = Math.min(15_000, remainingMs);
  }

  return aiUnavailable();
}
