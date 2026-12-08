'use client';

import type { JSX } from 'react';
import { DASH, formatKrw, formatPercent } from '@/lib/format';
import { skuRowId } from '@/lib/metrics/anchor';
import type { Kpis, SkuRow } from '@/types';
import { Badge } from './Badge';
import { HIGHLIGHT_CELL_CLASS, HIGHLIGHT_ROW_CLASS } from './rowAnchor';
import { TERM_TIPS, TermTooltip } from './TermTooltip';

const headingClass = 'whitespace-nowrap px-3 py-2 font-medium';
const numericHeadingClass = `${headingClass} text-right`;
const cellClass = 'border-t border-neutral-100 px-3 py-2';

function NumberCell({ value, negative = false, note }: { value: string; negative?: boolean; note?: string }) {
  let color = '';
  if (negative) color = ' text-red-600';
  else if (value === DASH) color = ' text-neutral-400';

  return (
    <td className={`${cellClass} whitespace-nowrap text-right tabular-nums${color}`}>
      {value}
      {note && <span className="text-xs text-neutral-500"> {note}</span>}
    </td>
  );
}

function AdStatus({ row }: { row: SkuRow }) {
  const acos = formatPercent(row.acos);
  const breakEvenAcos = formatPercent(row.break_even_acos);

  switch (row.ad_status) {
    case 'loss': {
      const tip = row.acos === null
        ? `광고 매출 없이 광고비 지출 — 광고비 ${formatKrw(row.ad_spend_krw)}`
        : `ACoS ${acos} > 손익분기 ACoS ${breakEvenAcos} — 광고비가 광고로 번 이익보다 큽니다`;
      return (
        <TermTooltip tip={tip} underline={false}>
          <Badge tone="negative">광고 손실</Badge>
        </TermTooltip>
      );
    }
    case 'ok':
      return (
        <TermTooltip tip={`ACoS ${acos} ≤ 손익분기 ACoS ${breakEvenAcos}`} underline={false}>
          <Badge tone="positive">정상</Badge>
        </TermTooltip>
      );
    case 'none':
      return <Badge tone="neutral">광고 없음</Badge>;
    case null:
      return <span className="text-neutral-400">{DASH}</span>;
  }
}

export function SkuTable({ rows, totals, highlightId }: {
  rows: SkuRow[];
  totals: Kpis;
  highlightId?: string | null;
}): JSX.Element {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-neutral-50 text-left text-xs font-medium text-neutral-500">
          <tr>
            <th scope="col" className={headingClass}>SKU</th>
            <th scope="col" className={headingClass}>상품명</th>
            <th scope="col" className={numericHeadingClass}>아마존 매출</th>
            <th scope="col" className={numericHeadingClass}>
              <TermTooltip tip={TERM_TIPS.coupang_revenue}>쿠팡 매출</TermTooltip>
            </th>
            <th scope="col" className={numericHeadingClass}>
              <TermTooltip tip={TERM_TIPS.profit}>순이익</TermTooltip>
            </th>
            <th scope="col" className={numericHeadingClass}>
              <TermTooltip tip={TERM_TIPS.margin}>마진율</TermTooltip>
            </th>
            <th scope="col" className={numericHeadingClass}>광고비</th>
            <th scope="col" className={numericHeadingClass}>
              <TermTooltip tip={TERM_TIPS.acos}>ACoS</TermTooltip>
            </th>
            <th scope="col" className={numericHeadingClass}>
              <TermTooltip tip={TERM_TIPS.break_even_acos}>손익분기 ACoS</TermTooltip>
            </th>
            <th scope="col" className={headingClass}>상태</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const id = skuRowId(row.sku);
            const highlighted = id === highlightId;
            let profitNote: string | undefined;
            if (row.profit_krw !== null) {
              if (row.amazon_profit_krw === null) profitNote = '아마존 제외';
              else if (row.coupang_profit_krw === null) profitNote = '쿠팡 제외';
            }

            return (
              <tr key={row.sku} id={id} className={highlighted ? HIGHLIGHT_ROW_CLASS : undefined}>
                <td className={`${cellClass} whitespace-nowrap font-mono${highlighted ? ` ${HIGHLIGHT_CELL_CLASS}` : ''}`}>
                  {row.sku}
                </td>
                <td className={cellClass}>
                  {row.name === null ? (
                    <span className="whitespace-nowrap text-neutral-500">상품 마스터에 없음</span>
                  ) : (
                    <div className="max-w-40 truncate" title={row.name}>{row.name}</div>
                  )}
                </td>
                <NumberCell value={formatKrw(row.amazon_revenue_krw)} />
                <NumberCell value={formatKrw(row.coupang_revenue_krw)} />
                <NumberCell value={formatKrw(row.profit_krw)} negative={(row.profit_krw ?? 0) < 0} note={profitNote} />
                <NumberCell value={formatPercent(row.margin)} negative={(row.margin ?? 0) < 0} />
                <NumberCell value={formatKrw(row.ad_spend_krw)} />
                <NumberCell value={formatPercent(row.acos)} negative={row.ad_status === 'loss' && row.acos !== null} />
                <NumberCell value={formatPercent(row.break_even_acos)} />
                <td className={`${cellClass} whitespace-nowrap`}><AdStatus row={row} /></td>
              </tr>
            );
          })}
        </tbody>
        <tfoot className="bg-neutral-50 font-semibold">
          <tr>
            <th scope="row" colSpan={2} className={`${cellClass} text-left`}>합계</th>
            <NumberCell value={formatKrw(totals.amazon_revenue_krw)} />
            <NumberCell value={formatKrw(totals.coupang_revenue_krw)} />
            <NumberCell value={formatKrw(totals.profit_krw)} negative={(totals.profit_krw ?? 0) < 0} />
            <NumberCell value={formatPercent(totals.margin)} negative={(totals.margin ?? 0) < 0} />
            <NumberCell value={formatKrw(totals.ad_spend_krw)} />
            <td className={cellClass} />
            <td className={cellClass} />
            <td className={cellClass} />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
