'use client';

import { DASH, formatPercent } from '@/lib/format';
import { Card } from './Card';
import { TermTooltip } from './TermTooltip';

interface KpiCardProps {
  label: string;
  tip?: string;
  value: string;
  change: number | null;
  previousMissing: boolean;
  invert?: boolean;
  kind?: 'percent' | 'pp';
}

export function KpiCard({ label, tip, value, change, previousMissing, invert = false, kind }: KpiCardProps) {
  let changeText = previousMissing ? '전주 데이터 없음' : DASH;
  let changeColor = previousMissing ? 'text-neutral-500' : 'text-neutral-400';

  if (!previousMissing && change !== null) {
    const magnitude = formatPercent(Math.abs(change));
    const displayChange = magnitude === formatPercent(0) ? 0 : change;
    const direction = displayChange > 0 ? '▲ ' : displayChange < 0 ? '▼ ' : '';
    const unit = kind === 'pp' ? 'p' : '';
    changeText = `${direction}${magnitude}${unit} 전주 대비`;

    const improved = invert ? displayChange < 0 : displayChange > 0;
    changeColor = displayChange === 0 ? 'text-neutral-500' : improved ? 'text-emerald-700' : 'text-red-600';
  }

  const valueColor = value === DASH ? 'text-neutral-400' : 'text-neutral-900';
  return (
    <Card title={tip ? <TermTooltip tip={tip}>{label}</TermTooltip> : label}>
      <p className={`text-2xl font-semibold tabular-nums ${valueColor}`}>{value}</p>
      <p className={`mt-1 text-xs tabular-nums ${changeColor}`}>{changeText}</p>
    </Card>
  );
}
