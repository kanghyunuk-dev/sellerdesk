'use client';

import type { JSX } from 'react';
import { DASH, formatChangeArrow, formatInt, formatKrw, formatWeek } from '@/lib/format';
import type { WeeklyReport } from '@/types';
import { Badge } from './Badge';
import { Card } from './Card';
import { decisionBadges } from './DecisionList';
import { CHANGE_TONE_CLASSES } from './KpiCard';

export function ReportHeadline({ report }: { report: WeeklyReport }): JSX.Element {
  const revenueChange = formatChangeArrow(report.change?.revenue_krw);
  const profitChange = formatChangeArrow(report.change?.profit_krw);
  const showChange = revenueChange !== null && profitChange !== null;
  const performance = [
    { label: '매출', change: revenueChange, amount: report.current.revenue_krw },
    { label: '순이익', change: profitChange, amount: report.current.profit_krw },
  ];
  const decisionCounts = [
    ['reorder', report.reorder.length],
    ['ad_cut', report.ad_loss.length],
    ['overdue', report.overdue.length],
  ] as const;
  const total = decisionCounts.reduce((sum, [, count]) => sum + count, 0);

  return (
    <Card title="결론">
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <p className="text-xs text-neutral-500">{showChange ? '전주 대비' : formatWeek(report.week)}</p>
          <div className="mt-1 flex flex-wrap gap-x-6 gap-y-2">
            {performance.map(({ label, change, amount }) => {
              const comparison = showChange ? change : null;
              const value = comparison?.text ?? formatKrw(amount);
              const amountColor = value === DASH ? 'text-neutral-400' : 'text-neutral-900';
              const color = comparison ? CHANGE_TONE_CLASSES[comparison.tone] : amountColor;
              return (
                <div key={label}>
                  <p className="text-xs text-neutral-500">{label}</p>
                  <p className={`text-2xl font-semibold tabular-nums ${color}`}>{value}</p>
                </div>
              );
            })}
          </div>
        </div>
        <div>
          <p className="text-xs text-neutral-500">결정할 일</p>
          {total > 0 ? (
            <>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-neutral-900">{formatInt(total)}건</p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {decisionCounts.map(([kind, count]) => {
                  const { label, tone } = decisionBadges[kind];
                  return (
                    <li key={kind}>
                      <Badge tone={count > 0 ? tone : 'neutral'}>{label} {formatInt(count)}</Badge>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <p className="mt-1 text-sm text-neutral-700">결정할 일이 없습니다</p>
          )}
        </div>
      </div>
    </Card>
  );
}
