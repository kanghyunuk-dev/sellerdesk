'use client';

import type { ReactNode } from 'react';
import { formatInt } from '@/lib/format';

interface CardProps {
  title: ReactNode;
  note?: ReactNode;
  count?: number;
  actions?: ReactNode;
  children: ReactNode;
}

export function Card({ title, note, count, actions, children }: CardProps) {
  return (
    <section className="rounded-md border border-neutral-200 bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-medium text-neutral-500">{title}</h2>
          {note != null && note !== false && <span className="text-xs text-neutral-500">{note}</span>}
          {count !== undefined && (
            <span className="rounded bg-neutral-100 px-1.5 text-xs tabular-nums">{formatInt(count)}</span>
          )}
        </div>
        {actions != null && actions !== false && <div className="shrink-0">{actions}</div>}
      </div>
      <div className="mt-2">{children}</div>
    </section>
  );
}
