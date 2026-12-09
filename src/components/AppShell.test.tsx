// @vitest-environment jsdom

import { render, screen, within } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import { expect, it, vi } from 'vitest';
import { useData } from '@/components/DataProvider';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { AppShell } from './AppShell';

vi.mock('@/components/DataProvider');
vi.mock('next/navigation', () => ({ usePathname: vi.fn() }));

it('사이드바와 샘플 배너를 표시하고 페이지 내용을 main에 렌더링한다', () => {
  vi.mocked(useData).mockReturnValue({
    ready: false,
    mode: 'sample',
    dataset: null,
    settings: DEFAULT_SETTINGS,
    model: null,
    upload: async () => [],
    updateSettings: () => null,
    reset: async () => {},
    storageError: false,
    loadError: false,
  });
  vi.mocked(usePathname).mockReturnValue('/');

  render(
    <AppShell>
      <h1>페이지 내용</h1>
    </AppShell>,
  );

  expect(screen.getByRole('link', { name: '개요' })).toBeInTheDocument();
  expect(screen.getByText(/^샘플 데이터입니다\./)).toBeInTheDocument();
  expect(within(screen.getByRole('main')).getByRole('heading', { name: '페이지 내용' })).toBeInTheDocument();
});
