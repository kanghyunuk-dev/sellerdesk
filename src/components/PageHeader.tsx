'use client';

import type { ReactNode } from 'react';
import { DASH, formatWeek } from '@/lib/format';
import type { DashboardModel } from '@/types';

interface PageHeaderProps {
  title: string;
  subtitle?: string | null;
  actions?: ReactNode;
}

export function periodSubtitle({ base_date: baseDate, week, report }: DashboardModel): string | null {
  if (baseDate === null) return null;
  if (report === null) return `기준일 ${baseDate} · 완성된 주 없음`;

  const range = week === null ? DASH : `${week.start} ~ ${week.end}`;
  const period = `기준일 ${baseDate} · 직전 완성 주 ${range}`;

  const comparison = report.previous ? `전주 ${formatWeek(report.prev_week)}와 비교` : '전주 데이터 없음';
  return `${period} · ${comparison}`;
}

export function PageHeader({ title, subtitle, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4 md:flex-nowrap">
      <div className="max-md:min-w-0">
        <h1 className="text-xl font-semibold text-neutral-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm tabular-nums text-neutral-500">{subtitle}</p>}
      </div>
      {actions != null && actions !== false && <div className="shrink-0">{actions}</div>}
    </header>
  );
}
