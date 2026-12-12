'use client';

import { useState, type JSX } from 'react';
import { toWorkbook } from '@/lib/report/workbook';
import type { WeeklyReport } from '@/types';

const EXCEL_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function ExcelDownloadButton({ report, warnings, comment }: {
  report: WeeklyReport;
  warnings: string[];
  comment?: string;
}): JSX.Element {
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const isLoading = status === 'loading';

  async function download() {
    setStatus('loading');

    try {
      const workbook = await toWorkbook(report, warnings, comment);
      const blob = new Blob([workbook], { type: EXCEL_MIME_TYPE });
      const link = document.createElement('a');
      link.download = `SellerDesk_주간리포트_${report.week.start}.xlsx`;
      const url = URL.createObjectURL(blob);

      try {
        link.href = url;
        document.body.append(link);
        link.click();
      } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }

      setStatus('idle');
    } catch {
      setStatus('error');
    }
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        className="whitespace-nowrap rounded-md bg-blue-700 px-3 py-1.5 text-sm text-white hover:bg-blue-800 disabled:bg-neutral-300"
        onClick={download}
        disabled={isLoading}
      >
        {isLoading ? '만드는 중…' : '엑셀 다운로드'}
      </button>
      <span role="status" className="sr-only">{isLoading ? '만드는 중…' : ''}</span>
      {status === 'error' && <p role="alert" className="text-sm text-red-600">엑셀 파일을 만들지 못했습니다</p>}
    </div>
  );
}
