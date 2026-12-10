// @vitest-environment jsdom

import { render, screen, within } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import { beforeEach, expect, it, vi } from 'vitest';
import { useData, type DataContextValue } from '@/components/DataProvider';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { AppShell } from './AppShell';

vi.mock('@/components/DataProvider');
vi.mock('next/navigation', () => ({ usePathname: vi.fn() }));

const sampleData: DataContextValue = {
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
  aiComment: null,
  setAiComment: () => {},
};

beforeEach(() => {
  vi.mocked(useData).mockReturnValue(sampleData);
  vi.mocked(usePathname).mockReturnValue('/');
});

it('사이드바와 샘플 배너를 표시하고 페이지 내용을 main에 렌더링한다', () => {
  render(
    <AppShell>
      <h1>페이지 내용</h1>
    </AppShell>,
  );

  expect(screen.getByRole('link', { name: '개요' })).toBeInTheDocument();
  expect(screen.getByText(/^샘플 데이터입니다\./)).toBeInTheDocument();
  expect(within(screen.getByRole('main')).getByRole('heading', { name: '페이지 내용' })).toBeInTheDocument();
});

it('화면 폭에 따라 메뉴와 본문 배치 및 본문 여백을 바꾼다', () => {
  const { container } = render(<AppShell>페이지 내용</AppShell>);
  const main = screen.getByRole('main');

  expect(container.firstElementChild).toHaveClass('flex', 'flex-col', 'md:flex-row');
  expect(main.parentElement).toHaveClass('min-w-0', 'flex-1');
  expect(main).toHaveClass('mx-auto', 'max-w-6xl', 'px-4', 'py-4', 'md:px-6', 'md:py-6');
});

it('두 알림 띠를 샘플 배너보다 앞에 표시한다', () => {
  vi.mocked(useData).mockReturnValue({ ...sampleData, loadError: true, storageError: true });
  render(<AppShell>페이지 내용</AppShell>);

  const alerts = screen.getAllByRole('alert');
  const sampleBanner = screen.getByText(/^샘플 데이터입니다\./);
  expect(alerts).toHaveLength(2);
  for (const alert of alerts) {
    expect(alert.compareDocumentPosition(sampleBanner)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  }
});
