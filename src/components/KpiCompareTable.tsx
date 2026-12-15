'use client';

import type { JSX } from 'react';
import { DASH, formatChangeRate, formatKrw, formatPercent, formatPointChange, formatWeek } from '@/lib/format';
import type { WeeklyReport } from '@/types';
import { TERM_TIPS, TermTooltip } from './TermTooltip';

const indicators = [
  { label: '매출', valueKey: 'revenue_krw', changeKey: 'revenue_krw' },
  { label: '순이익(환불 차감 전)', valueKey: 'profit_krw', changeKey: 'profit_krw' },
  { label: '마진율', valueKey: 'margin', changeKey: 'margin_pp' },
  { label: '광고비', valueKey: 'ad_spend_krw', changeKey: 'ad_spend_krw' },
] as const;

const headingClass = 'whitespace-nowrap px-3 py-2 font-medium';
const cellClass = 'border-t border-neutral-100 px-3 py-2';
const numberClass = `${cellClass} whitespace-nowrap text-right tabular-nums`;

export function KpiCompareTable({ report }: { report: WeeklyReport }): JSX.Element {
  const { week, prev_week: prevWeek, current, previous, change } = report;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-neutral-50 text-left text-xs font-medium text-neutral-500">
          <tr>
            <th scope="col" className={headingClass}>지표</th>
            <th scope="col" className={`${headingClass} text-right tabular-nums`}>{formatWeek(week)}</th>
            <th scope="col" className={`${headingClass} text-right tabular-nums`}>전주 {formatWeek(prevWeek)}</th>
            <th scope="col" className={`${headingClass} text-right`}>증감</th>
          </tr>
        </thead>
        <tbody>
          {indicators.map(({ label, valueKey, changeKey }) => {
            const isMargin = valueKey === 'margin';
            const formatValue = isMargin ? formatPercent : formatKrw;
            const formatChange = isMargin ? formatPointChange : formatChangeRate;
            const currentText = formatValue(current[valueKey]);
            const previousText = previous === null ? '전주 데이터 없음' : formatValue(previous[valueKey]);
            const previousColor = previous === null ? ' text-neutral-500' : previousText === DASH ? ' text-neutral-400' : '';
            const changeValue = previous === null ? null : change?.[changeKey] ?? null;
            const changeText = formatChange(changeValue);

            let changeColor = 'text-neutral-400';
            if (changeValue !== null && changeText !== DASH) {
              const improved = valueKey === 'ad_spend_krw' ? changeValue < 0 : changeValue > 0;
              changeColor = changeText === formatChange(0)
                ? 'text-neutral-500'
                : improved ? 'text-emerald-700' : 'text-red-600';
            }

            return (
              <tr key={valueKey}>
                <th scope="row" className={`${cellClass} whitespace-nowrap text-left font-medium`}>
                  {valueKey === 'profit_krw' ? <TermTooltip tip={TERM_TIPS.profit}>{label}</TermTooltip> : label}
                </th>
                <td className={`${numberClass}${currentText === DASH ? ' text-neutral-400' : ''}`}>{currentText}</td>
                <td className={`${numberClass}${previousColor}`}>{previousText}</td>
                <td className={`${numberClass} ${changeColor}`}>{changeText}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
