// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { WarningBox } from './WarningBox';

it('경고 목록을 텍스트로 표시한다', () => {
  const warnings = ['마진 계산에는 상품 마스터가 필요합니다', '상품 마스터에 없는 SKU: <b>001</b>'];
  render(<WarningBox warnings={warnings} />);

  expect(screen.getByRole('heading', { name: '확인이 필요한 데이터' })).toBeInTheDocument();
  expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(warnings);
});

it('같은 경고 문구가 반복되어도 키 경고 없이 모두 표시한다', () => {
  const warning = '마진 계산에는 상품 마스터가 필요합니다';
  const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

  try {
    render(<WarningBox warnings={[warning, warning]} />);

    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([warning, warning]);
    expect(consoleError).not.toHaveBeenCalled();
  } finally {
    consoleError.mockRestore();
  }
});

it('경고가 없으면 아무것도 표시하지 않는다', () => {
  const { container } = render(<WarningBox warnings={[]} />);

  expect(container).toBeEmptyDOMElement();
});
