'use client';

import { useEffect, useState, type JSX } from 'react';
import { clear } from '@/lib/store';

const secondaryClass = 'rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-50';
const disabledClass = 'disabled:border-neutral-300 disabled:bg-neutral-300 disabled:text-white';

export function ErrorRecovery({ error, onRetry }: { error: unknown; onRetry: () => void }): JSX.Element {
  const [isClearing, setIsClearing] = useState(false);

  useEffect(() => {
    console.error(error);
  }, [error]);

  async function clearAndReload() {
    setIsClearing(true);
    await clear();
    window.location.reload();
  }

  return (
    <div className="space-y-3 rounded-md border border-neutral-200 bg-white p-4">
      <p className="text-sm text-neutral-700" role="alert">예상하지 못한 오류가 발생했습니다.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onRetry} className={secondaryClass}>
          다시 시도
        </button>
        <button
          type="button"
          onClick={clearAndReload}
          className={`${secondaryClass} ${disabledClass}`}
          disabled={isClearing}
        >
          {isClearing ? '지우는 중…' : '저장 데이터 지우기'}
        </button>
      </div>
      <span role="status" className="sr-only">{isClearing ? '지우는 중…' : ''}</span>
    </div>
  );
}
