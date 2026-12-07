'use client';

import { DASH, formatPercent } from '@/lib/format';
import { Card } from './Card';

interface KpiCardProps {
  label: string;
  value: string;
  change: number | null;
  previousMissing: boolean;
  invert?: boolean;
  kind?: 'percent' | 'pp';
}

export function KpiCard({ label, value, change, previousMissing, invert = false, kind }: KpiCardProps) {
  let changeText = previousMissing ? '전주 데이터 없음' : DASH;
  let changeColor = 'text-neutral-400';

  if (!previousMissing && change !== null) {
    const direction = change > 0 ? '▲ ' : change < 0 ? '▼ ' : '';
    const magnitude = formatPercent(Math.abs(change));
    const unit = kind === 'pp' ? 'p' : '';
    changeText = `${direction}${magnitude}${unit} 전주 대비`;

    const improved = invert ? change < 0 : change > 0;
    changeColor = change === 0 ? 'text-neutral-500' : improved ? 'text-emerald-700' : 'text-red-600';
  }

  const valueColor = value === DASH ? 'text-neutral-400' : 'text-neutral-900';
  return (
    <Card title={label}>
      <p className={`text-2xl font-semibold tabular-nums ${valueColor}`}>{value}</p>
      <p className={`mt-1 text-xs tabular-nums ${changeColor}`}>{changeText}</p>
    </Card>
  );
}
