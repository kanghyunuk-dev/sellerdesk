// @vitest-environment jsdom

import { render, screen, within } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useData, type DataContextValue } from '@/components/DataProvider';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { generateSample } from '@/lib/sample/generate';
import { Sidebar } from './Sidebar';

vi.mock('@/components/DataProvider');
vi.mock('next/navigation', () => ({ usePathname: vi.fn() }));

const dataset = generateSample();
const model = computeDashboard(dataset, DEFAULT_SETTINGS);
const sampleData: DataContextValue = {
  ready: true,
  mode: 'sample',
  dataset,
  settings: DEFAULT_SETTINGS,
  model,
  upload: async () => [],
  updateSettings: () => null,
  reset: async () => {},
  storageError: false,
  loadError: false,
  aiComment: null,
  setAiComment: () => {},
};

describe('Sidebar', () => {
  beforeEach(() => {
    vi.mocked(useData).mockReturnValue(sampleData);
    vi.mocked(usePathname).mockReturnValue('/');
  });

  it('개요 메뉴를 활성화하고 확인 필요 3건과 샘플 데이터 상태를 보여 준다', () => {
    render(<Sidebar />);

    const menu = screen.getByRole('navigation');
    const link = within(menu).getByRole('link', { name: /개요/ });
    const skuLink = within(menu).getByRole('link', { name: 'SKU 성과' });
    const inventoryLink = within(menu).getByRole('link', { name: '재고·발주' });
    const reportLink = within(menu).getByRole('link', { name: '주간 리포트' });
    const dataLink = within(menu).getByRole('link', { name: '데이터' });
    expect(within(menu).getAllByRole('link')).toEqual([link, skuLink, inventoryLink, reportLink, dataLink]);
    expect(skuLink).toHaveAttribute('href', '/sku');
    expect(skuLink).not.toHaveAttribute('aria-current');
    expect(inventoryLink).toHaveAttribute('href', '/inventory');
    expect(inventoryLink).not.toHaveAttribute('aria-current');
    expect(reportLink).toHaveAttribute('href', '/report');
    expect(reportLink).not.toHaveAttribute('aria-current');
    expect(dataLink).toHaveAttribute('href', '/data');
    expect(dataLink).not.toHaveAttribute('aria-current');
    expect(link).toHaveAttribute('href', '/');
    expect(link).toHaveAttribute('aria-current', 'page');
    expect(link).toHaveClass('bg-blue-50', 'text-blue-700', 'font-semibold');
    expect(within(link).getByText('3')).toHaveClass('bg-red-50', 'text-red-700');
    expect(screen.getByText('샘플 데이터')).toBeInTheDocument();
    expect(screen.getByText('기준일 2026-11-29')).toBeInTheDocument();
    expect(screen.getByText('환율 $1 = 1,400원')).toBeInTheDocument();
  });

  it('한 개의 주 메뉴를 모바일에서 가로로 스크롤할 수 있게 배치한다', () => {
    render(<Sidebar />);

    const aside = screen.getByRole('complementary');
    const menu = screen.getByRole('navigation', { name: '주 메뉴' });

    expect(aside).toHaveClass('w-full', 'border-b', 'border-neutral-200', 'bg-white', 'md:w-56', 'md:border-b-0', 'md:border-r');
    expect(screen.getAllByRole('navigation')).toEqual([menu]);
    expect(screen.getAllByRole('link')).toEqual(within(menu).getAllByRole('link'));
    expect(screen.getAllByRole('link')).toHaveLength(5);
    expect(within(menu).getByRole('list')).toHaveClass('flex', 'snap-x', 'overflow-x-auto', 'md:block', 'md:snap-none');

    for (const item of within(menu).getAllByRole('listitem')) {
      expect(item).toHaveClass('shrink-0', 'whitespace-nowrap');
      expect(within(item).getByRole('link')).toHaveClass('focus-visible:snap-end');
    }

    const overviewLink = within(menu).getByRole('link', { name: /개요/ });
    expect(within(overviewLink).getByText('확인 필요')).toHaveClass('sr-only');
  });

  it('모바일에서는 제품명만 남기고 부제와 데이터 상태 영역을 숨긴다', () => {
    render(<Sidebar />);

    expect(screen.getByText('SellerDesk')).toBeVisible();
    expect(screen.getByText('셀러 운영 대시보드')).toHaveClass('hidden', 'md:block');

    const dataStatus = screen.getByText('샘플 데이터').parentElement!;
    expect(dataStatus).toHaveClass('hidden', 'md:block');
    expect(within(dataStatus).getByText('기준일 2026-11-29')).toBeInTheDocument();
    expect(within(dataStatus).getByText('환율 $1 = 1,400원')).toBeInTheDocument();
  });

  it('루트 경로 밖에서는 개요 메뉴를 비활성으로 표시한다', () => {
    vi.mocked(usePathname).mockReturnValue('/other');
    render(<Sidebar />);

    const link = screen.getByRole('link', { name: /개요/ });
    expect(link).not.toHaveAttribute('aria-current');
    expect(link).not.toHaveClass('bg-blue-50');
  });

  it.each(['/sku', '/sku/x'])('%s 경로에서는 SKU 성과 메뉴를 활성화한다', (pathname) => {
    vi.mocked(usePathname).mockReturnValue(pathname);
    render(<Sidebar />);

    const link = screen.getByRole('link', { name: 'SKU 성과' });
    expect(link).toHaveAttribute('aria-current', 'page');
    expect(link).toHaveClass('bg-blue-50', 'text-blue-700', 'font-semibold');
    expect(screen.getByRole('link', { name: /개요/ })).not.toHaveAttribute('aria-current');
  });

  it('SKU 성과와 접두사만 같은 경로에서는 SKU 성과 메뉴를 비활성으로 표시한다', () => {
    vi.mocked(usePathname).mockReturnValue('/sku-report');
    render(<Sidebar />);

    const link = screen.getByRole('link', { name: 'SKU 성과' });
    expect(link).not.toHaveAttribute('aria-current');
    expect(link).not.toHaveClass('bg-blue-50');
  });

  it('재고·발주 경로에서는 재고·발주 메뉴를 활성화한다', () => {
    vi.mocked(usePathname).mockReturnValue('/inventory');
    render(<Sidebar />);

    const link = screen.getByRole('link', { name: '재고·발주' });
    expect(link).toHaveAttribute('aria-current', 'page');
    expect(link).toHaveClass('bg-blue-50', 'text-blue-700', 'font-semibold');
  });

  it('주간 리포트 경로에서는 주간 리포트 메뉴를 활성화한다', () => {
    vi.mocked(usePathname).mockReturnValue('/report');
    render(<Sidebar />);

    const link = screen.getByRole('link', { name: '주간 리포트' });
    expect(link).toHaveAttribute('aria-current', 'page');
    expect(link).toHaveClass('bg-blue-50', 'text-blue-700', 'font-semibold');
  });

  it('데이터 경로에서는 데이터 메뉴를 활성화한다', () => {
    vi.mocked(usePathname).mockReturnValue('/data');
    render(<Sidebar />);

    const link = screen.getByRole('link', { name: '데이터' });
    expect(link).toHaveAttribute('aria-current', 'page');
    expect(link).toHaveClass('bg-blue-50', 'text-blue-700', 'font-semibold');
  });

  it.each([
    { ready: false, model },
    { ready: true, model: null },
  ])('준비되지 않았거나 모델이 없으면 기준일을 대시로 표시한다', (state) => {
    vi.mocked(useData).mockReturnValue({ ...sampleData, ...state });
    render(<Sidebar />);

    expect(screen.getByRole('link', { name: '개요' })).toBeInTheDocument();
    expect(screen.queryByText('3')).not.toBeInTheDocument();
    expect(screen.getByText('기준일 —')).toBeInTheDocument();
  });

  it('확인 필요 항목이 없으면 배지를 숨기고 내 데이터 상태를 보여 준다', () => {
    vi.mocked(useData).mockReturnValue({ ...sampleData, mode: 'user', model: { ...model, actions: [] } });
    render(<Sidebar />);

    expect(screen.getByRole('link', { name: '개요' })).toBeInTheDocument();
    expect(screen.queryByText('0')).not.toBeInTheDocument();
    expect(screen.getByText('내 데이터')).toBeInTheDocument();
  });
});
