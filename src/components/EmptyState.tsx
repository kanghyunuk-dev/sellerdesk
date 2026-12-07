'use client';

import type { ReactNode } from 'react';

interface EmptyStateProps {
  title: string;
  description: string;
  children?: ReactNode;
}

export function EmptyState({ title, description, children }: EmptyStateProps) {
  return (
    <section className="rounded-md border border-neutral-200 bg-white p-4 text-sm">
      <h2 className="font-semibold text-neutral-900">{title}</h2>
      <p className="mt-1 text-neutral-500">{description}</p>
      {children != null && children !== false && <div className="mt-3">{children}</div>}
    </section>
  );
}
