'use client';

import type { JSX } from 'react';
import { DASH, formatInt } from '@/lib/format';
import { poRowId } from '@/lib/metrics/anchor';
import type { OverdueRow } from '@/types';
import { HIGHLIGHT_CELL_CLASS, HIGHLIGHT_ROW_CLASS } from './rowAnchor';
import { TermTooltip } from './TermTooltip';

const headingClass = 'whitespace-nowrap px-3 py-2 font-medium';
const numericHeadingClass = `${headingClass} text-right`;
const cellClass = 'border-t border-neutral-100 px-3 py-2';
const codeCellClass = `${cellClass} whitespace-nowrap font-mono`;
const numericCellClass = `${cellClass} whitespace-nowrap text-right tabular-nums`;

export function OverdueTable({ rows, baseDate, highlightId }: {
  rows: OverdueRow[];
  baseDate: string | null;
  highlightId?: string | null;
}): JSX.Element {
  if (rows.length === 0) return <p className="text-sm text-neutral-500">미납 발주가 없습니다</p>;

  const seenIds = new Set<string>();

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-neutral-50 text-left text-xs font-medium text-neutral-500">
          <tr>
            <th scope="col" className={headingClass}>PO</th>
            <th scope="col" className={headingClass}>SKU</th>
            <th scope="col" className={headingClass}>상품명</th>
            <th scope="col" className={numericHeadingClass}>확정</th>
            <th scope="col" className={numericHeadingClass}>입고</th>
            <th scope="col" className={numericHeadingClass}>부족</th>
            <th scope="col" className={headingClass}>입고 예정일</th>
            <th scope="col" className={numericHeadingClass}>지연</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const id = poRowId(row.po_id);
            const firstRowForPo = !seenIds.has(id);
            seenIds.add(id);
            const highlighted = id === highlightId;

            return (
              <tr key={`${id}:${index}`} id={firstRowForPo ? id : undefined} className={highlighted ? HIGHLIGHT_ROW_CLASS : undefined}>
                <td className={`${codeCellClass}${highlighted ? ` ${HIGHLIGHT_CELL_CLASS}` : ''}`}>{row.po_id}</td>
                <td className={codeCellClass}>{row.sku}</td>
                <td className={cellClass}>
                  {row.name === null ? (
                    <span className="whitespace-nowrap text-neutral-500">상품 마스터에 없음</span>
                  ) : (
                    <div className="max-w-40 truncate" title={row.name}>{row.name}</div>
                  )}
                </td>
                <td className={numericCellClass}>{formatInt(row.confirmed_qty)}</td>
                <td className={numericCellClass}>{formatInt(row.received_qty)}</td>
                <td className={`${numericCellClass} text-red-600`}>{formatInt(row.shortfall_qty)}</td>
                <td className={`${cellClass} whitespace-nowrap tabular-nums`}>{row.expected_date}</td>
                <td className={numericCellClass}>
                  <TermTooltip tip={`기준일 ${baseDate ?? DASH} − 입고 예정일 ${row.expected_date}`} underline={false}>
                    {row.days_overdue}일
                  </TermTooltip>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
