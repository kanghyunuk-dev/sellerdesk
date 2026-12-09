'use client';

import { ErrorRecovery } from '@/components/ErrorRecovery';
import './globals.css';

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="ko">
      <head>
        <title>SellerDesk · 셀러 운영 대시보드</title>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body className="bg-neutral-50 text-neutral-900 antialiased">
        <main className="mx-auto max-w-6xl px-6 py-6">
          <ErrorRecovery error={error} onRetry={retry} />
        </main>
      </body>
    </html>
  );
}
