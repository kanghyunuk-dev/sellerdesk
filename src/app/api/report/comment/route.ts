import { z } from 'zod';
import { cleanComment } from '@/lib/report/ai';
import { summarize } from '@/services/gemini';
import type { AiInput } from '@/types';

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

function aiUnavailable(reason: 'missing_api_key' | 'missing_model' | 'summarize_failed' | 'empty_comment'): Response {
  console.error('[ai-comment]', reason);
  return Response.json({ error: 'ai_unavailable' }, { status: 502 });
}

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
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
  } catch {
    return aiUnavailable('summarize_failed');
  }

  const comment = cleanComment(text);
  if (!comment) return aiUnavailable('empty_comment');

  return Response.json({ comment });
}
