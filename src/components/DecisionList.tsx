'use client';

import Link from 'next/link';
import type { JSX } from 'react';
import type { DecisionItem } from '@/types';
import { Badge } from './Badge';

export const decisionBadges = {
  reorder: { label: '발주', tone: 'warning' },
  ad_cut: { label: '광고 축소', tone: 'negative' },
  overdue: { label: '쿠팡 미납', tone: 'negative' },
} as const;

export function DecisionList({ items }: { items: DecisionItem[] }): JSX.Element {
  if (items.length === 0) {
    return <p className="text-sm text-neutral-500">결정할 일이 없습니다</p>;
  }

  return (
    <ul>
      {items.map((item, index) => {
        const { label, tone } = decisionBadges[item.kind];

        return (
          <li key={`${item.href}:${item.sku}:${index}`} className="border-t border-neutral-100 first:border-t-0">
            <Link
              href={item.href}
              className="flex items-start gap-2 px-2 py-2 text-sm hover:bg-neutral-50 transition-colors"
            >
              <span className="shrink-0 whitespace-nowrap"><Badge tone={tone}>{label}</Badge></span>
              <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <p className="font-medium text-neutral-900">
                  {item.name ?? (
                    <span className="font-normal text-neutral-500">상품 마스터에 없음</span>
                  )}{' '}
                  <span className="font-normal text-neutral-500">{item.sku}</span>
                </p>
                <p className="mt-0.5 text-xs tabular-nums text-neutral-700">{item.text}</p>
              </div>
              <span className="shrink-0 whitespace-nowrap text-xs text-blue-700">근거 →</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
