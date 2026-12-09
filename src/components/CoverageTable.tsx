'use client';

import type { JSX } from 'react';
import { DASH, formatInt } from '@/lib/format';
import { FILE_KIND_LABELS, FILE_KINDS } from '@/lib/import/schema';
import { templateCsv, toCsv } from '@/lib/sample/csv';
import { generateSample } from '@/lib/sample/generate';
import type { Coverage, FileKind } from '@/types';
import { downloadFile } from './downloadFile';

const csvType = 'text/csv;charset=utf-8';
const headingClass = 'whitespace-nowrap px-3 py-2 font-medium';
const cellClass = 'border-t border-neutral-100 px-3 py-2';
const buttonClass = 'min-h-6 text-sm text-blue-700 hover:underline';

function downloadSample(kind: FileKind): void {
  const sample = generateSample();
  downloadFile(`SellerDesk_샘플_${kind}.csv`, toCsv(kind, sample[kind]), csvType);
}

export function CoverageTable({ coverage }: { coverage: Coverage }): JSX.Element {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-neutral-50 text-left text-xs font-medium text-neutral-500">
          <tr>
            <th scope="col" className={headingClass}>종류</th>
            <th scope="col" className={`${headingClass} text-right`}>행 수</th>
            <th scope="col" className={headingClass}>기간</th>
            <th scope="col" className={headingClass}>내려받기</th>
          </tr>
        </thead>
        <tbody>
          {FILE_KINDS.map((kind) => {
            const label = FILE_KIND_LABELS[kind];
            const { rows, start, end } = coverage[kind];
            const period = kind !== 'products' && start !== null && end !== null ? `${start} ~ ${end}` : DASH;

            return (
              <tr key={kind}>
                <th scope="row" className={`${cellClass} whitespace-nowrap text-left font-medium`}>{label}</th>
                <td className={`${cellClass} text-right tabular-nums${rows === 0 ? ' text-neutral-500' : ''}`}>
                  {rows === 0 ? '없음' : formatInt(rows)}
                </td>
                <td className={`${cellClass} whitespace-nowrap tabular-nums${period === DASH ? ' text-neutral-400' : ''}`}>
                  {period}
                </td>
                <td className={cellClass}>
                  <div className="flex gap-3 whitespace-nowrap">
                    <button
                      type="button"
                      className={buttonClass}
                      aria-label={`${label} 빈 양식 내려받기`}
                      onClick={() => downloadFile(`SellerDesk_빈양식_${kind}.csv`, templateCsv(kind), csvType)}
                    >
                      빈 양식
                    </button>
                    <button
                      type="button"
                      className={buttonClass}
                      aria-label={`${label} 샘플 CSV 내려받기`}
                      onClick={() => downloadSample(kind)}
                    >
                      샘플 CSV
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
