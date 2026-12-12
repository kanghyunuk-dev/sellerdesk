'use client';

export function WarningBox({ warnings }: { warnings: string[] }) {
  if (warnings.length === 0) return null;

  return (
    <section className="rounded-md border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-sm text-orange-700">
      <h2 className="font-semibold">확인이 필요한 데이터</h2>
      <ul className="mt-1 list-disc pl-5">
        {warnings.map((warning, index) => <li key={`${index}:${warning}`}>{warning}</li>)}
      </ul>
    </section>
  );
}
