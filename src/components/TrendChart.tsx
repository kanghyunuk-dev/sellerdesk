'use client';

import type { JSX } from 'react';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { DASH, formatKrw, formatManwon, formatShortDate, formatWeek } from '@/lib/format';
import { addDays } from '@/lib/metrics/period';
import type { TrendPoint } from '@/types';

const axisTick = { fill: '#525252', fontSize: 12 };

function formatTrendWeek(start: string): string {
  return formatWeek({ start, end: addDays(start, 6) });
}

export function TrendChart({ points }: { points: TrendPoint[] }): JSX.Element {
  return (
    <>
      <ResponsiveContainer width="100%" height={240} className="tabular-nums">
        <ComposedChart data={points} title="주별 매출·순이익">
          <CartesianGrid vertical={false} stroke="#e5e5e5" />
          <XAxis dataKey="week_start" tickFormatter={formatShortDate} tick={axisTick} interval="preserveStartEnd" />
          <YAxis tickFormatter={formatManwon} tick={axisTick} width="auto" />
          <Legend
            verticalAlign="top"
            align="left"
            wrapperStyle={{ paddingBottom: 12 }}
            formatter={(name) => <span className="text-xs text-neutral-700">{name}</span>}
          />
          <Tooltip
            labelFormatter={(label) => typeof label === 'string' ? formatTrendWeek(label) : DASH}
            formatter={(value) => formatKrw(typeof value === 'number' ? value : null)}
            filterNull={false}
            isAnimationActive={false}
            contentStyle={{ fontSize: 12 }}
            itemStyle={{ color: '#404040' }}
          />
          <Bar dataKey="revenue_krw" name="매출" fill="#d4d4d4" isAnimationActive={false} />
          <Line
            dataKey="profit_krw"
            name="순이익"
            stroke="#1d4ed8"
            strokeWidth={2}
            dot
            connectNulls={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
      <div className="sr-only">
        <table>
          <caption>주별 매출·순이익</caption>
          <thead>
            <tr>
              <th scope="col">주</th>
              <th scope="col">매출</th>
              <th scope="col">순이익</th>
            </tr>
          </thead>
          <tbody>
            {points.map(({ week_start, revenue_krw, profit_krw }) => (
              <tr key={week_start}>
                <td>{formatTrendWeek(week_start)}</td>
                <td>{formatKrw(revenue_krw)}</td>
                <td>{formatKrw(profit_krw)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
