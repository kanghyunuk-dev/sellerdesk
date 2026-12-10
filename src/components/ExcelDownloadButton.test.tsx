// @vitest-environment jsdom

import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { toWorkbook } from '@/lib/report/workbook';
import { generateSample } from '@/lib/sample/generate';
import { ExcelDownloadButton } from './ExcelDownloadButton';

vi.mock('@/lib/report/workbook');

const { report } = computeDashboard(generateSample(), DEFAULT_SETTINGS);
if (report === null) throw new Error('샘플 리포트가 필요합니다');

const objectUrl = 'blob:weekly-report';
const createObjectURL = vi.fn<(blob: Blob) => string>();
const revokeObjectURL = vi.fn<(url: string) => void>();

beforeEach(() => {
  vi.resetAllMocks();
  createObjectURL.mockReturnValue(objectUrl);
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = createObjectURL;
    static revokeObjectURL = revokeObjectURL;
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('파일을 만드는 동안 버튼을 비활성화하고, 완성된 엑셀을 내려받은 뒤 임시 URL을 해제한다', async () => {
  const user = userEvent.setup();
  const workbook = Promise.withResolvers<ArrayBuffer>();
  vi.mocked(toWorkbook).mockReturnValue(workbook.promise);
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const warnings = ['마진 계산에는 상품 마스터가 필요합니다'];
  render(<ExcelDownloadButton report={report} warnings={warnings} />);
  const status = screen.getByRole('status');
  expect(status).toBeEmptyDOMElement();

  await user.click(screen.getByRole('button', { name: '엑셀 다운로드' }));

  expect(toWorkbook).toHaveBeenCalledExactlyOnceWith(report, warnings, undefined);
  expect(screen.getByRole('button', { name: '만드는 중…' })).toBeDisabled();
  expect(screen.getByRole('status')).toBe(status);
  expect(status).toHaveTextContent('만드는 중…');
  expect(click).not.toHaveBeenCalled();

  vi.useFakeTimers();
  await act(async () => {
    workbook.resolve(new ArrayBuffer(4));
  });
  expect(screen.getByRole('button', { name: '엑셀 다운로드' })).toBeEnabled();
  expect(screen.getByRole('status')).toBe(status);
  expect(status).toBeEmptyDOMElement();

  expect(createObjectURL).toHaveBeenCalledExactlyOnceWith(expect.any(Blob));
  const [[blob]] = createObjectURL.mock.calls;
  expect(blob.type).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  expect(blob.size).toBe(4);
  expect(click).toHaveBeenCalledTimes(1);
  const [link] = click.mock.contexts;
  expect(link).toHaveAttribute('href', objectUrl);
  expect(link).toHaveAttribute('download', 'SellerDesk_주간리포트_2026-11-23.xlsx');
  expect(link).not.toBeInTheDocument();
  expect(revokeObjectURL).not.toHaveBeenCalled();
  vi.advanceTimersByTime(9_999);
  expect(revokeObjectURL).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith(objectUrl);
  expect(click).toHaveBeenCalledBefore(revokeObjectURL);
});

it('AI 코멘트를 엑셀 생성 함수로 전달한다', async () => {
  const user = userEvent.setup();
  const warnings = ['마진 계산에는 상품 마스터가 필요합니다'];
  const comment = '발주를 먼저 검토하세요.';
  vi.mocked(toWorkbook).mockResolvedValueOnce(new ArrayBuffer(4));
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  render(<ExcelDownloadButton report={report} warnings={warnings} comment={comment} />);

  await user.click(screen.getByRole('button', { name: '엑셀 다운로드' }));

  expect(toWorkbook).toHaveBeenCalledExactlyOnceWith(report, warnings, comment);
});

it('엑셀 생성이 실패하면 오류를 표시하고 다시 누를 수 있게 한다', async () => {
  const user = userEvent.setup();
  vi.mocked(toWorkbook).mockRejectedValueOnce(new Error('생성 실패'));
  render(<ExcelDownloadButton report={report} warnings={[]} />);

  await user.click(screen.getByRole('button', { name: '엑셀 다운로드' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('엑셀 파일을 만들지 못했습니다');
  expect(screen.getByRole('button', { name: '엑셀 다운로드' })).toBeEnabled();
  expect(createObjectURL).not.toHaveBeenCalled();
});
