'use client';

import type { ReactNode } from 'react';
import { AppNotices } from './AppNotices';
import { SampleBanner } from './SampleBanner';
import { Sidebar } from './Sidebar';

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen bg-neutral-50">
      <Sidebar />
      <div className="min-w-0 flex-1">
        <AppNotices />
        <SampleBanner />
        <main className="mx-auto max-w-6xl px-6 py-6">{children}</main>
      </div>
    </div>
  );
}
