import { DASH, formatChangeArrow, formatInt, formatKrw, formatPercent, formatWeek } from '@/lib/format';
import { summaryLines } from '@/lib/metrics/summary';
import type { DecisionKind, WeeklyReport } from '@/types';
import { cleanComment } from './ai';
import { decisionItems } from './decisions';

const decisionLabels: Record<DecisionKind, string> = {
  reorder: '발주',
  ad_cut: '광고 축소',
  overdue: '쿠팡 미납',
};

function singleLine(text: string): string {
  return text
    .replace(/[\s\u0085]+/g, (whitespace) => /[\r\n\u0085\u2028\u2029\v\f]/.test(whitespace) ? ' ' : whitespace)
    .trim();
}

export function toMarkdown(report: WeeklyReport, warnings: readonly string[], comment?: string): string {
  const { week, current, previous, change } = report;
  const items = decisionItems(report);
  const decisions = items.length === 0
    ? ['[결정할 일]', '- 없음']
    : [
      `[결정할 일 ${formatInt(items.length)}건]`,
      ...items.map(({ kind, name, sku, text }) => {
        const cleanSku = singleLine(sku);
        const product = name === null ? cleanSku : `${singleLine(name)}(${cleanSku})`;
        return `- ${decisionLabels[kind]} · ${product}: ${singleLine(text)}`;
      }),
    ];

  const indicators = [
    ['매출', formatKrw(current.revenue_krw), formatChangeArrow(change?.revenue_krw)?.text],
    ['순이익(환불 차감 전)', formatKrw(current.profit_krw), formatChangeArrow(change?.profit_krw)?.text],
    ['마진율', formatPercent(current.margin), formatChangeArrow(change?.margin_pp, { points: true })?.text],
    ['광고비', formatKrw(current.ad_spend_krw), formatChangeArrow(change?.ad_spend_krw, { invert: true })?.text],
  ];
  const kpiLines = indicators.map(([label, value, changeText]) => {
    const comparison = previous === null ? '전주 데이터 없음' : changeText ?? DASH;
    return `- ${label} ${value} (${comparison})`;
  });

  const lines = [
    singleLine(report.headline),
    `SellerDesk 주간 리포트 · ${formatWeek(week)}`,
    '',
    '[3줄 요약]',
    ...summaryLines(report).map((line) => `- ${singleLine(line)}`),
    '',
    ...decisions,
    '',
    '[KPI (전주 대비)]',
    ...kpiLines,
  ];
  const cleanedComment = cleanComment(comment ?? '');
  if (cleanedComment) {
    lines.push('', '[AI 코멘트 (AI 생성 · 수치는 위 목록 기준)]', cleanedComment);
  }
  if (warnings.length > 0) {
    lines.push('', '[확인이 필요한 데이터]', ...warnings.map((warning) => `- ${singleLine(warning)}`));
  }

  return lines.join('\n').replace(/\r\n?/g, '\n').replace(/\n+$/, '');
}
