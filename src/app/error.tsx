'use client';

export default function ErrorBoundary({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="space-y-3 rounded-md border border-neutral-200 bg-white p-4">
      <p className="text-sm text-neutral-700" role="alert">예상하지 못한 오류가 발생했습니다.</p>
      <button
        type="button"
        onClick={reset}
        className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-50"
      >
        다시 시도
      </button>
    </div>
  );
}
