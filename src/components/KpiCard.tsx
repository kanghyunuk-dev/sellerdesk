'use client';

import { DASH, formatChangeArrow, type ChangeTone } from '@/lib/format';
import { Card } from './Card';
import { TermTooltip } from './TermTooltip';

export const CHANGE_TONE_CLASSES: Record<ChangeTone, string> = {
  positive: 'text-emerald-700',
  negative: 'text-red-600',
  neutral: 'text-neutral-500',
};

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
  const changeArrow = formatChangeArrow(change, { invert, points: kind === 'pp' });
  let changeText = previousMissing ? '전주 데이터 없음' : DASH;
  let changeColor = previousMissing ? 'text-neutral-500' : 'text-neutral-400';

  if (!previousMissing && changeArrow !== null) {
    changeText = `${changeArrow.text} 전주 대비`;
    changeColor = CHANGE_TONE_CLASSES[changeArrow.tone];
  }

  const valueColor = value === DASH ? 'text-neutral-400' : 'text-neutral-900';
  return (
    <Card title={tip ? <TermTooltip tip={tip}>{label}</TermTooltip> : label}>
      <p className={`text-2xl font-semibold tabular-nums ${valueColor}`}>{value}</p>
      <p className={`mt-1 text-xs tabular-nums ${changeColor}`}>{changeText}</p>
    </Card>
  );
}
