'use client';

import type { JSX } from 'react';
import { DASH, formatUsd } from '@/lib/format';
import type { SettlementSummaryRow } from '@/types';

const headingClass = 'whitespace-nowrap px-3 py-2 font-medium';
const numericHeadingClass = `${headingClass} text-right`;
const cellClass = 'whitespace-nowrap border-t border-neutral-100 px-3 py-2';

function UsdCell({ amount }: { amount: number }) {
  const value = formatUsd(amount);
  return (
    <td className={`${cellClass} text-right tabular-nums${value === DASH ? ' text-neutral-400' : ''}`}>
      {value}
    </td>
  );
}

export function SettlementTable({ rows }: { rows: SettlementSummaryRow[] }): JSX.Element {
  if (rows.length === 0) {
    return <p className="text-sm text-neutral-500">정산 데이터가 없습니다</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-neutral-50 text-left text-xs font-medium text-neutral-500">
          <tr>
            <th scope="col" className={headingClass}>정산 ID</th>
            <th scope="col" className={headingClass}>기간</th>
            <th scope="col" className={numericHeadingClass}>판매</th>
            <th scope="col" className={numericHeadingClass}>수수료</th>
            <th scope="col" className={numericHeadingClass}>환불</th>
            <th scope="col" className={numericHeadingClass}>기타</th>
            <th scope="col" className={numericHeadingClass}>합계</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.settlement_id}>
              <td className={cellClass}>{row.settlement_id}</td>
              <td className={`${cellClass} tabular-nums`}>{row.start} ~ {row.end}</td>
              <UsdCell amount={row.sales_usd} />
              <UsdCell amount={row.fees_usd} />
              <UsdCell amount={row.refund_usd} />
              <UsdCell amount={row.other_usd} />
              <UsdCell amount={row.total_usd} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
