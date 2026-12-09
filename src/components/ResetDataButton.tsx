'use client';

import { useEffect, useRef, useState, type JSX } from 'react';
import { useData } from '@/components/DataProvider';

const secondaryClass = 'rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-50';
const disabledClass = 'disabled:border-neutral-300 disabled:bg-neutral-300 disabled:text-white';

export function ResetDataButton(): JSX.Element | null {
  const { mode, reset } = useData();
  const [status, setStatus] = useState<'idle' | 'confirming' | 'resetting'>('idle');
  const focusTarget = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const isResetting = status === 'resetting';

  useEffect(() => {
    if (status === 'confirming' || restoreFocus.current) {
      focusTarget.current?.focus();
      restoreFocus.current = false;
    }
  }, [status]);

  function cancel() {
    restoreFocus.current = true;
    setStatus('idle');
  }

  async function confirmReset() {
    setStatus('resetting');
    await reset();
    setStatus('idle');
  }

  if (mode !== 'user') return null;

  return (
    <div>
      {status === 'idle' ? (
        <button type="button" ref={focusTarget} className={secondaryClass} onClick={() => setStatus('confirming')}>
          내 데이터 지우기
        </button>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-neutral-700">저장된 데이터와 설정을 모두 지웁니다. 되돌릴 수 없습니다.</p>
          <div className="flex gap-2">
            <button
              type="button"
              className={`rounded-md bg-red-600 px-3 py-1.5 text-sm text-white hover:bg-red-700 ${disabledClass}`}
              disabled={isResetting}
              onClick={confirmReset}
            >
              {isResetting ? '지우는 중…' : '지우기'}
            </button>
            <button
              type="button"
              ref={focusTarget}
              className={`${secondaryClass} ${disabledClass}`}
              disabled={isResetting}
              onClick={cancel}
            >
              취소
            </button>
          </div>
        </div>
      )}
      <span role="status" className="sr-only">{isResetting ? '지우는 중…' : ''}</span>
    </div>
  );
}
