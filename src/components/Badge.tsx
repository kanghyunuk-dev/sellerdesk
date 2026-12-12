'use client';

import type { ReactNode } from 'react';

const toneClasses = {
  negative: 'bg-red-50 text-red-700',
  warning: 'bg-orange-50 text-orange-700',
  positive: 'bg-emerald-50 text-emerald-700',
  neutral: 'bg-neutral-100 text-neutral-500',
};

export function Badge({ tone, children }: { tone: keyof typeof toneClasses; children: ReactNode }) {
  return <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${toneClasses[tone]}`}>{children}</span>;
}
