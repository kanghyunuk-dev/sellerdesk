import type { AiInput, WeeklyReport } from '@/types';

const MAX_AI_ITEMS = 10;

export function toAiInput(report: WeeklyReport): AiInput {
  const { week, current, previous, change } = report;

  return {
    week,
    current,
    previous,
    change,
    reorder: report.reorder.slice(0, MAX_AI_ITEMS).map(({ sku, days_of_cover, lead_time_days, suggested_qty }) => ({
      sku,
      days_of_cover,
      lead_time_days,
      suggested_qty,
    })),
    ad_loss: report.ad_loss.slice(0, MAX_AI_ITEMS).map(({ sku, acos, break_even_acos, ad_spend_usd }) => ({
      sku,
      acos,
      break_even_acos,
      ad_spend_usd,
    })),
    overdue: report.overdue.slice(0, MAX_AI_ITEMS).map(({ sku, shortfall_qty, days_overdue }) => ({
      sku,
      shortfall_qty,
      days_overdue,
    })),
  };
}

export function cleanComment(text: string): string {
  return text
    .split(/\r\n|[\r\n\u0085\u2028\u2029\v\f]/)
    .map((line) => line.trim()
      .replace(/^#+\s*/, '')
      .replace(/^[*•] /, '- ')
      .replace(/\*\*|__|`/g, '')
      .trim())
    .filter((line) => line !== '')
    .join('\n');
}
