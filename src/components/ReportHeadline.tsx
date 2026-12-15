'use client';

import type { JSX } from 'react';
import { DASH, formatChangeArrow, formatInt, formatKrw, formatWeek, type ChangeArrow } from '@/lib/format';
import { headlineParts } from '@/lib/metrics/summary';
import type { WeeklyReport } from '@/types';
import { Badge } from './Badge';
import { Card } from './Card';
import { decisionBadges } from './DecisionList';
import { CHANGE_TONE_CLASSES } from './KpiCard';

function ChangeValue({ comparison }: { comparison: ChangeArrow }): JSX.Element {
  const { direction, magnitude } = comparison;
  return (
    <>
      {direction && (
        <>
          <span aria-hidden="true">{direction === 'increase' ? '▲ ' : '▼ '}</span>
          <span className="sr-only">{direction === 'increase' ? '증가 ' : '감소 '}</span>
        </>
      )}
      {magnitude}
    </>
  );
}

export function ReportHeadline({ report }: { report: WeeklyReport }): JSX.Element {
  const { showChange, amazonChange, counts, total } = headlineParts(report);
  const performance = [
    { label: '매출', key: 'revenue_krw' },
    { label: '순이익', key: 'profit_krw' },
  ] as const;
  const decisionKinds = ['reorder', 'ad_cut', 'overdue'] as const;

  return (
    <Card title="결론">
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <p className="text-xs text-neutral-500">{showChange ? '전주 대비' : formatWeek(report.week)}</p>
          <div className="mt-1 flex flex-wrap gap-x-6 gap-y-2">
            {performance.map(({ label, key }) => {
              const comparison = showChange ? formatChangeArrow(report.change?.[key]) : null;
              const amazonComparison = formatChangeArrow(amazonChange?.[key]);
              const amountText = formatKrw(report.current[key]);
              const amountColor = amountText === DASH ? 'text-neutral-400' : 'text-neutral-900';
              const color = comparison ? CHANGE_TONE_CLASSES[comparison.tone] : amountColor;
              return (
                <div key={label}>
                  <p className="text-xs text-neutral-500">{label}</p>
                  <p className={`text-2xl font-semibold tabular-nums ${color}`}>
                    {comparison ? <ChangeValue comparison={comparison} /> : amountText}
                  </p>
                  {amazonComparison && (
                    <p className={`mt-1 text-xs tabular-nums ${CHANGE_TONE_CLASSES[amazonComparison.tone]}`}>
                      아마존 <ChangeValue comparison={amazonComparison} />
                    </p>
                  )}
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
                {decisionKinds.map((kind) => {
                  const count = counts[kind];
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
