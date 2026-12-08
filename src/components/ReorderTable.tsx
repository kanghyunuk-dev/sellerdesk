'use client';

import type { JSX } from 'react';
import { DASH, formatDays, formatDecimal1, formatInt } from '@/lib/format';
import { skuRowId } from '@/lib/metrics/anchor';
import type { ReorderRow, Settings } from '@/types';
import { Badge } from './Badge';
import { HIGHLIGHT_CELL_CLASS, HIGHLIGHT_ROW_CLASS } from './rowAnchor';
import { TERM_TIPS, TermTooltip } from './TermTooltip';

const headingClass = 'whitespace-nowrap px-3 py-2 font-medium';
const numericHeadingClass = `${headingClass} text-right`;
const cellClass = 'border-t border-neutral-100 px-3 py-2';

function NumberCell({ value, atMoq = false }: { value: string; atMoq?: boolean }) {
  return (
    <td className={`${cellClass} whitespace-nowrap text-right tabular-nums${value === DASH ? ' text-neutral-400' : ''}`}>
      {value}
      {atMoq && <span className="text-xs text-neutral-500"> MOQ</span>}
    </td>
  );
}

function StockStatus({ row, safetyDays }: { row: ReorderRow; safetyDays: number }) {
  switch (row.status) {
    case 'stockout':
      return (
        <TermTooltip tip={`재고 0개 · 일평균 수요 ${formatDecimal1(row.daily_demand)}개`} underline={false}>
          <Badge tone="negative">품절</Badge>
        </TermTooltip>
      );
    case 'risk': {
      const tip = `소진 예상 ${formatDays(row.days_of_cover)} < 리드타임 ${formatDays(row.lead_time_days)} + 안전재고 ${formatDays(safetyDays)} = ${formatDays(row.threshold_days)}`;
      return (
        <TermTooltip tip={tip} underline={false}>
          <Badge tone="warning">품절 위험</Badge>
        </TermTooltip>
      );
    }
    case 'no_lead_time': {
      const tip = row.name === null
        ? '상품 마스터에 없는 SKU라 리드타임을 알 수 없어 품절 위험을 판정하지 못했습니다. 상품 마스터에 추가하면 계산합니다.'
        : '상품 마스터에 리드타임(lead_time_days)이 없어 품절 위험을 판정하지 못했습니다. 리드타임을 채우면 계산합니다.';
      return (
        <TermTooltip tip={tip} underline={false}>
          <Badge tone="neutral">리드타임 없음</Badge>
        </TermTooltip>
      );
    }
    case 'ok':
      return <Badge tone="positive">정상</Badge>;
    case 'no_demand':
      return <Badge tone="neutral">수요 없음</Badge>;
  }
}

export function ReorderTable({ rows, settings, highlightId }: {
  rows: ReorderRow[];
  settings: Settings;
  highlightId?: string | null;
}): JSX.Element {
  if (rows.length === 0) return <p className="text-sm text-neutral-500">재고 데이터가 없습니다</p>;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-neutral-50 text-left text-xs font-medium text-neutral-500">
          <tr>
            <th scope="col" className={headingClass}>상태</th>
            <th scope="col" className={headingClass}>SKU</th>
            <th scope="col" className={headingClass}>상품명</th>
            <th scope="col" className={numericHeadingClass}>
              <TermTooltip tip={TERM_TIPS.stock}>재고(가용 + 입고 예정)</TermTooltip>
            </th>
            <th scope="col" className={numericHeadingClass}>
              <TermTooltip tip={TERM_TIPS.daily_demand}>일평균 수요</TermTooltip>
            </th>
            <th scope="col" className={numericHeadingClass}>
              <TermTooltip tip={TERM_TIPS.days_of_cover}>소진 예상일</TermTooltip>
            </th>
            <th scope="col" className={numericHeadingClass}>리드타임</th>
            <th scope="col" className={numericHeadingClass}>
              <TermTooltip tip={TERM_TIPS.threshold_days}>기준 일수</TermTooltip>
            </th>
            <th scope="col" className={numericHeadingClass}>
              <TermTooltip tip={TERM_TIPS.suggested_qty}>추천 수량</TermTooltip>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const id = skuRowId(row.sku);
            const highlighted = id === highlightId;
            const atMoq = row.moq !== null && row.moq > 0 && row.suggested_qty === row.moq;

            return (
              <tr key={row.sku} id={id} className={highlighted ? HIGHLIGHT_ROW_CLASS : undefined}>
                <td className={`${cellClass} whitespace-nowrap${highlighted ? ` ${HIGHLIGHT_CELL_CLASS}` : ''}`}>
                  <StockStatus row={row} safetyDays={settings.safety_days} />
                </td>
                <td className={`${cellClass} whitespace-nowrap font-mono`}>{row.sku}</td>
                <td className={cellClass}>
                  {row.name === null ? (
                    <span className="whitespace-nowrap text-neutral-500">상품 마스터에 없음</span>
                  ) : (
                    <div className="max-w-40 truncate" title={row.name}>{row.name}</div>
                  )}
                </td>
                <NumberCell value={formatInt(row.stock)} />
                <NumberCell value={formatDecimal1(row.daily_demand)} />
                <NumberCell value={formatDays(row.days_of_cover)} />
                <NumberCell value={formatDays(row.lead_time_days)} />
                <NumberCell value={formatDays(row.threshold_days)} />
                <NumberCell value={formatInt(row.suggested_qty)} atMoq={atMoq} />
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
