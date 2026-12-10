// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useData, type DataContextValue } from '@/components/DataProvider';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { AppNotices } from './AppNotices';

vi.mock('@/components/DataProvider');
vi.mock('next/navigation', () => ({ usePathname: vi.fn() }));

const initialData: DataContextValue = {
  ready: true,
  mode: 'user',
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
const loadMessage = '저장된 데이터를 읽지 못했습니다. 데이터 화면에서 파일을 다시 올려 주세요';
const storageMessage = '브라우저에 저장할 수 없어 새로고침하면 사라집니다';
const linkName = '데이터 화면으로 →';

describe('AppNotices', () => {
  beforeEach(() => {
    vi.mocked(useData).mockReturnValue(initialData);
    vi.mocked(usePathname).mockReturnValue('/');
  });

  it('오류가 없으면 아무것도 그리지 않는다', () => {
    const { container } = render(<AppNotices />);

    expect(container).toBeEmptyDOMElement();
  });

  it.each(['/', '/data-preview'])('%s에서 불러오기 오류와 데이터 화면 링크를 보여 준다', (pathname) => {
    vi.mocked(useData).mockReturnValue({ ...initialData, loadError: true });
    vi.mocked(usePathname).mockReturnValue(pathname);
    render(<AppNotices />);

    expect(screen.getByRole('alert')).toHaveTextContent(loadMessage);
    expect(screen.getByRole('link', { name: linkName })).toHaveAttribute('href', '/data');
  });

  it.each(['/data', '/data/', '/data/settings'])('%s에서 불러오기 오류 문장만 보여 준다', (pathname) => {
    vi.mocked(useData).mockReturnValue({ ...initialData, loadError: true });
    vi.mocked(usePathname).mockReturnValue(pathname);
    render(<AppNotices />);

    expect(screen.getByRole('alert')).toHaveTextContent(loadMessage);
    expect(screen.queryByRole('link', { name: linkName })).not.toBeInTheDocument();
  });

  it('저장 오류를 알림으로 보여 준다', () => {
    vi.mocked(useData).mockReturnValue({ ...initialData, storageError: true });
    render(<AppNotices />);

    expect(screen.getByRole('alert')).toHaveTextContent(storageMessage);
  });

  it('두 오류가 있으면 불러오기 오류를 먼저 보여 준다', () => {
    vi.mocked(useData).mockReturnValue({ ...initialData, loadError: true, storageError: true });
    render(<AppNotices />);

    const alerts = screen.getAllByRole('alert');
    expect(alerts).toHaveLength(2);
    expect(alerts[0]).toHaveTextContent(loadMessage);
    expect(alerts[1]).toHaveTextContent(storageMessage);
  });
});
