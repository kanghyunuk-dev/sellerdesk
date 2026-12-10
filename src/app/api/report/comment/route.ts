import { z } from 'zod';
import { cleanComment } from '@/lib/report/ai';
import { summarize } from '@/services/gemini';
import type { AiInput } from '@/types';

export const maxDuration = 30;

const MAX_BODY_BYTES = 16 * 1024;
const LOG_LINE_BREAKS = /[\r\n\u0085\u2028\u2029\v\f]+/g;
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const sku = z.string().min(1).max(100);
const finiteNumber = z.number();
const nullableNumber = finiteNumber.nullable();

const kpis = z.object({
  revenue_krw: finiteNumber,
  amazon_revenue_krw: finiteNumber,
  coupang_revenue_krw: finiteNumber,
  profit_krw: nullableNumber,
  margin: nullableNumber,
  ad_spend_krw: finiteNumber,
}).strict();

const aiInputSchema: z.ZodType<AiInput> = z.object({
  week: z.object({ start: date, end: date }).strict(),
  current: kpis,
  previous: kpis.nullable(),
  change: z.object({
    revenue_krw: nullableNumber,
    profit_krw: nullableNumber,
    margin_pp: nullableNumber,
    ad_spend_krw: nullableNumber,
  }).strict().nullable(),
  reorder: z.array(z.object({
    sku,
    days_of_cover: nullableNumber,
    lead_time_days: nullableNumber,
    suggested_qty: nullableNumber,
  }).strict()).max(10),
  ad_loss: z.array(z.object({
    sku,
    acos: nullableNumber,
    break_even_acos: nullableNumber,
    ad_spend_usd: finiteNumber,
  }).strict()).max(10),
  overdue: z.array(z.object({
    sku,
    shortfall_qty: finiteNumber,
    days_overdue: finiteNumber,
  }).strict()).max(10),
}).strict();

function summarizeErrorDetails(error: unknown, sensitiveValues: readonly string[]): (string | number)[] {
  if (!(error instanceof Error)) return [];

  const { name, message } = error;
  // SDK 오류가 요청 내용을 JSON 문자열 안에 담아 돌려줄 수도 있다.
  const sensitiveTexts = sensitiveValues.flatMap((value) => [value, JSON.stringify(value).slice(1, -1)]);
  if (sensitiveTexts.some((value) => name.includes(value) || message.includes(value))) return [];

  const logName = name.replace(LOG_LINE_BREAKS, ' ');
  const logMessage = message.replace(LOG_LINE_BREAKS, ' ').slice(0, 300);
  const status = 'status' in error && typeof error.status === 'number' ? error.status : undefined;
  return status === undefined ? [logName, logMessage] : [logName, status, logMessage];
}

function aiUnavailable(
  reason: 'missing_api_key' | 'missing_model' | 'summarize_failed' | 'empty_comment',
  details: (string | number)[] = [],
): Response {
  console.error('[ai-comment]', reason, ...details);
  return Response.json({ error: 'ai_unavailable' }, { status: 502 });
}

export async function POST(request: Request): Promise<Response> {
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

  let text: string;
  try {
    text = await summarize(input.data, { apiKey, model, timeoutMs: 15_000 });
  } catch (error) {
    const details = summarizeErrorDetails(error, [
      apiKey, requestBody, JSON.stringify(body), JSON.stringify(input.data),
    ]);
    return aiUnavailable('summarize_failed', details);
  }

  const comment = cleanComment(text);
  if (!comment) return aiUnavailable('empty_comment');

  return Response.json({ comment });
}
