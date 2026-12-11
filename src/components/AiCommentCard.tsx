'use client';

import { useState, type JSX } from 'react';
import { useData } from '@/components/DataProvider';
import { productNames, toAiInput, withProductNames } from '@/lib/report/ai';
import type { TrendPoint, WeeklyReport } from '@/types';

export function AiCommentCard({ report, trend }: { report: WeeklyReport; trend: TrendPoint[] }): JSX.Element {
  const { aiComment, setAiComment } = useData();
  const [request, setRequest] = useState<{ report: WeeklyReport; status: 'idle' | 'loading' | 'error' }>({
    report,
    status: 'idle',
  });

  if (request.report !== report) {
    setRequest({ report, status: 'idle' });
  }

  const isLoading = request.status === 'loading';
  const hasError = request.status === 'error';

  async function generateComment() {
    setRequest({ report, status: 'loading' });
    let comment: unknown;

    try {
      const response = await fetch('/api/report/comment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(toAiInput(report, trend)),
        signal: AbortSignal.timeout(35_000),
      });
      if (response.status === 200) {
        const body: { comment?: unknown } | null = await response.json();
        comment = body?.comment;
      }
    } catch {
      comment = null;
    }

    const commentText = typeof comment === 'string' && comment.trim() !== '' ? comment : null;
    if (commentText !== null) {
      setAiComment(withProductNames(commentText, productNames(report)), report);
    }
    setRequest((current) => current.report === report
      ? { report, status: commentText === null ? 'error' : 'idle' }
      : current);
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          type="button"
          className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-50 disabled:border-neutral-300 disabled:bg-neutral-300 disabled:text-white"
          onClick={generateComment}
          disabled={isLoading}
          aria-busy={isLoading}
        >
          {isLoading ? '만드는 중…' : hasError ? '다시 시도' : 'AI 코멘트 생성'}
        </button>
        <span role="status" className="sr-only">{isLoading ? '만드는 중…' : ''}</span>
        {hasError && (
          <p role="alert" className="text-sm text-red-700">AI 코멘트를 만들지 못했습니다</p>
        )}
        <p className="text-xs text-neutral-500">집계 수치만 Google Gemini로 전송됩니다</p>
      </div>
      {aiComment && (
        <>
          <p className="mt-3 text-sm leading-relaxed whitespace-pre-line text-neutral-700">{aiComment}</p>
          <p className="mt-2 text-xs text-neutral-500">AI 생성 · 수치는 위 표 기준</p>
        </>
      )}
    </>
  );
}
