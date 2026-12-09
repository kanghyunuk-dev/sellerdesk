// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useData, type DataContextValue } from '@/components/DataProvider';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { SampleBanner } from './SampleBanner';

vi.mock('@/components/DataProvider');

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
};
const message = '샘플 데이터입니다. 가상 브랜드 상품 12개의 90일치로 계산한 화면입니다.';

describe('SampleBanner', () => {
  it('샘플 모드에서 샘플 데이터 안내를 보여 준다', () => {
    vi.mocked(useData).mockReturnValue(initialData);
    render(<SampleBanner />);

    expect(screen.getByText(message)).toBeInTheDocument();
  });

  it('내 데이터 모드에서 샘플 데이터 안내를 숨긴다', () => {
    vi.mocked(useData).mockReturnValue({ ...initialData, mode: 'user' });
    render(<SampleBanner />);

    expect(screen.queryByText(message)).not.toBeInTheDocument();
  });
});
