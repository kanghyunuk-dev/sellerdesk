'use client';

import { useLayoutEffect, useRef, useState, type JSX } from 'react';

export function MessengerText({ text }: { text: string }): JSX.Element {
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const [previousText, setPreviousText] = useState(text);
  const resetTimer = useRef<number>(undefined);
  const copyAttempt = useRef(0);

  if (text !== previousText) {
    setPreviousText(text);
    setStatus('idle');
  }

  useLayoutEffect(() => () => {
    copyAttempt.current += 1;
    window.clearTimeout(resetTimer.current);
  }, [text]);

  async function copy() {
    const attempt = ++copyAttempt.current;
    let result: 'copied' | 'error' = 'copied';

    try {
      await navigator.clipboard.writeText(text);
    } catch {
      result = 'error';
    }

    if (attempt !== copyAttempt.current) return;

    window.clearTimeout(resetTimer.current);
    setStatus(result);
    if (result === 'copied') {
      resetTimer.current = window.setTimeout(() => setStatus('idle'), 2000);
    }
  }

  return (
    <>
      <textarea
        readOnly
        value={text}
        rows={14}
        aria-label="메신저용 글"
        className="w-full rounded-md border border-neutral-300 bg-neutral-50 p-3 font-mono text-sm"
      />
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          className="shrink-0 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-50"
          onClick={copy}
        >
          {status === 'copied' ? '복사했습니다' : '복사'}
        </button>
        {status === 'error' && (
          <p role="alert" className="text-sm text-red-700">복사하지 못했습니다. 글을 직접 선택해 복사해 주세요.</p>
        )}
      </div>
    </>
  );
}
