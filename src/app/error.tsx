'use client';

import { ErrorRecovery } from '@/components/ErrorRecovery';

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <ErrorRecovery error={error} onRetry={reset} />;
}
