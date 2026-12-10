// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useData, type DataContextValue } from '@/components/DataProvider';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { SampleBanner } from './SampleBanner';

vi.mock('@/components/DataProvider');
vi.mock('next/navigation', () => ({ usePathname: vi.fn() }));

const initialData: DataContextValue = {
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
const message = '샘플 데이터입니다. 가상 브랜드 상품 12개의 90일치로 계산한 화면입니다.';

describe('SampleBanner', () => {
  beforeEach(() => {
    vi.mocked(useData).mockReturnValue(initialData);
    vi.mocked(usePathname).mockReturnValue('/');
  });

  it.each(['/', '/data-preview'])('%s에서 샘플 데이터 안내와 업로드 링크를 보여 준다', (pathname) => {
    vi.mocked(usePathname).mockReturnValue(pathname);
    render(<SampleBanner />);

    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '내 데이터 올리기 →' })).toHaveAttribute('href', '/data');
  });

  it.each(['/data', '/data/', '/data/settings'])('%s에서 샘플 배너 전체를 숨긴다', (pathname) => {
    vi.mocked(usePathname).mockReturnValue(pathname);
    const { container } = render(<SampleBanner />);

    expect(container).toBeEmptyDOMElement();
  });

  it('내 데이터 모드에서 샘플 데이터 안내를 숨긴다', () => {
    vi.mocked(useData).mockReturnValue({ ...initialData, mode: 'user' });
    render(<SampleBanner />);

    expect(screen.queryByText(message)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '내 데이터 올리기 →' })).not.toBeInTheDocument();
  });
});
