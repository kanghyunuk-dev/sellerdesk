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
  const changeArrow = previousMissing ? null : formatChangeArrow(change, { invert, points: kind === 'pp' });
  const fallbackText = previousMissing ? '전주 데이터 없음' : DASH;
  const fallbackColor = previousMissing ? 'text-neutral-500' : 'text-neutral-400';
  const changeColor = changeArrow ? CHANGE_TONE_CLASSES[changeArrow.tone] : fallbackColor;

  const valueColor = value === DASH ? 'text-neutral-400' : 'text-neutral-900';
  return (
    <Card title={tip ? <TermTooltip tip={tip}>{label}</TermTooltip> : label}>
      <p className={`text-lg font-semibold tabular-nums [overflow-wrap:anywhere] max-md:tracking-tighter md:text-2xl ${valueColor}`}>
        {value}
      </p>
      <p className={`mt-1 text-xs tabular-nums ${changeColor}`}>
        {changeArrow ? (
          <>
            {changeArrow.direction && (
              <>
                <span aria-hidden="true">{changeArrow.direction === 'increase' ? '▲ ' : '▼ '}</span>
                <span className="sr-only">{changeArrow.direction === 'increase' ? '증가 ' : '감소 '}</span>
              </>
            )}
            {changeArrow.magnitude} 전주 대비
          </>
        ) : fallbackText}
      </p>
    </Card>
  );
}
