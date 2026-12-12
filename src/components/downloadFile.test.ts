// @vitest-environment jsdom

import { afterEach, expect, it, vi } from 'vitest';
import { downloadFile } from './downloadFile';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('숨긴 링크로 파일을 내려받고 링크와 임시 URL을 정리한다', () => {
  vi.useFakeTimers();
  const fileName = 'SellerDesk_빈양식_products.csv';
  const type = 'text/csv;charset=utf-8';
  const objectUrl = 'blob:csv';
  const createObjectURL = vi.fn<(blob: Blob) => string>().mockReturnValue(objectUrl);
  const revokeObjectURL = vi.fn<(url: string) => void>();
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = createObjectURL;
    static revokeObjectURL = revokeObjectURL;
  });
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    expect(this).toBeInTheDocument();
    expect(this).not.toBeVisible();
    expect(this).toHaveAttribute('download', fileName);
    expect(this).toHaveAttribute('href', objectUrl);
  });

  downloadFile(fileName, 'sku,name', type);

  expect(createObjectURL).toHaveBeenCalledExactlyOnceWith(expect.any(Blob));
  expect(createObjectURL.mock.calls[0][0].type).toBe(type);
  expect(click).toHaveBeenCalledTimes(1);
  expect(click.mock.contexts[0]).not.toBeInTheDocument();
  expect(revokeObjectURL).not.toHaveBeenCalled();

  vi.runAllTimers();

  expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith(objectUrl);
});
