// @vitest-environment jsdom

import { act, createEvent, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { useData, type DataContextValue } from '@/components/DataProvider';
import { FILE_ERRORS } from '@/lib/import/read';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { generateSample } from '@/lib/sample/generate';
import type { ImportResult } from '@/types';
import { UploadPanel } from './UploadPanel';

vi.mock('@/components/DataProvider');

const dataset = generateSample();
const model = computeDashboard(dataset, DEFAULT_SETTINGS);
const upload = vi.fn<DataContextValue['upload']>();
const data: DataContextValue = {
  ready: true,
  mode: 'user',
  dataset,
  settings: DEFAULT_SETTINGS,
  model,
  upload,
  updateSettings: () => null,
  reset: async () => {},
  storageError: false,
  loadError: false,
  aiComment: null,
  setAiComment: () => {},
};
const salesResult: ImportResult = {
  file_name: '판매.csv',
  kind: 'amazon_sales',
  rows: [
    { date: '2026-11-29', sku: 'OF-LAM20', units_ordered: 2, ordered_product_sales_usd: 20 },
    { date: '2026-11-01', sku: 'OF-LAM20', units_ordered: 1, ordered_product_sales_usd: 10 },
  ],
  errors: [],
  file_error: null,
};
const productsResult: ImportResult = {
  file_name: '상품.csv',
  kind: 'products',
  rows: dataset.products.slice(0, 1),
  errors: [],
  file_error: null,
};
const templateHint = '빈 양식은 아래 보유 데이터 표에서 받습니다.';
const retryHint = '고친 파일만 다시 올리면 됩니다. 다른 종류의 데이터는 그대로입니다.';
const productsWarning = '마진 계산에는 상품 마스터가 필요합니다';

function renderPanel() {
  const { container } = render(<UploadPanel />);
  const input = container.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('파일 입력이 필요합니다');
  return input;
}

beforeEach(() => {
  upload.mockReset().mockResolvedValue([salesResult]);
  vi.mocked(useData).mockReturnValue(data);
});

it('처음에는 업로드 안내 두 줄과 파일 선택 버튼만 표시한다', () => {
  const input = renderPanel();

  expect(screen.getByText('표준 양식 CSV를 여러 개 한 번에 올릴 수 있습니다. 개요를 계산하려면 상품 마스터와 아마존 판매·광고가 필요합니다. 빈 양식은 아래 보유 데이터 표에서 받습니다.')).toBeInTheDocument();
  expect(screen.getByText('같은 종류를 다시 올리면 그 종류는 통째로 바뀝니다. 최근 4주 이상이 담긴 파일을 올려 주세요.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '파일 선택' })).toBeEnabled();
  expect(input).not.toBeVisible();
  expect(input).toHaveAttribute('multiple');
  expect(input).toHaveAttribute('accept', '.csv,text/csv');
  expect(screen.queryByText(/파일을 반영했습니다|반영한 파일이 없습니다/)).not.toBeInTheDocument();
  expect(screen.queryByRole('article')).not.toBeInTheDocument();
});

it('선택한 두 파일을 함께 올리고 반영 결과를 파일 순서대로 표시한다', async () => {
  const user = userEvent.setup();
  const sales = new File(['판매'], salesResult.file_name, { type: 'text/csv' });
  const products = new File(['상품'], productsResult.file_name, { type: 'text/csv' });
  upload.mockResolvedValue([salesResult, productsResult]);
  const input = renderPanel();
  const openPicker = vi.spyOn(input, 'click');

  await user.click(screen.getByRole('button', { name: '파일 선택' }));
  expect(openPicker).toHaveBeenCalledTimes(1);
  await user.upload(input, [sales, products]);

  expect(upload).toHaveBeenCalledExactlyOnceWith([sales, products]);
  expect(screen.getByRole('status')).toHaveTextContent('2개 파일을 반영했습니다 · 기준일 2026-11-29');
  expect(screen.getByRole('link', { name: '개요에서 확인 →' })).toHaveAttribute('href', '/');
  expect(screen.getAllByText('반영됨')).toHaveLength(2);
  const [salesCard, productsCard] = screen.getAllByRole('article');
  expect(within(salesCard).getByTitle(sales.name)).toHaveTextContent(sales.name);
  expect(within(salesCard).getByText('아마존 판매')).toBeInTheDocument();
  expect(within(salesCard).getByText('기간 2026-11-01 ~ 2026-11-29')).toBeInTheDocument();
  expect(within(salesCard).getByText('반영 2행')).toBeInTheDocument();
  expect(within(productsCard).getByTitle(products.name)).toHaveTextContent(products.name);
  expect(within(productsCard).getByText('상품 마스터')).toBeInTheDocument();
  expect(within(productsCard).getByText('반영 1행')).toBeInTheDocument();
  expect(within(productsCard).queryByText(/^기간/)).not.toBeInTheDocument();
  expect(screen.queryByText(productsWarning)).not.toBeInTheDocument();
});

it.each([
  { when: '포커스가 비어 있으면', keepFocus: false },
  { when: '다른 입력에 포커스가 있으면', keepFocus: true },
])('내 데이터를 지우면 결과를 지우고 $when 알맞은 위치에 포커스를 둔다', async ({ keepFocus }) => {
  const user = userEvent.setup();
  const view = <><UploadPanel /><input aria-label="다른 입력" /></>;
  const { container, rerender } = render(view);
  const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
  await user.upload(input, new File([''], salesResult.file_name));
  expect(screen.getByText('1개 파일을 반영했습니다 · 기준일 2026-11-29')).toBeInTheDocument();
  expect(screen.getByRole('article')).toBeInTheDocument();

  const otherInput = screen.getByRole('textbox', { name: '다른 입력' });
  otherInput.focus();
  if (!keepFocus) otherInput.blur();
  expect(keepFocus ? otherInput : document.body).toHaveFocus();
  vi.mocked(useData).mockReturnValue({ ...data, mode: 'sample' });
  rerender(<><UploadPanel /><input aria-label="다른 입력" /></>);

  expect(screen.queryByText(/파일을 반영했습니다/)).not.toBeInTheDocument();
  expect(screen.queryByRole('article')).not.toBeInTheDocument();
  expect(keepFocus ? otherInput : screen.getByRole('button', { name: '파일 선택' })).toHaveFocus();
});

it('샘플에서 내 데이터로 바뀌어도 첫 업로드의 요약과 결과 카드를 유지한다', async () => {
  const user = userEvent.setup();
  vi.mocked(useData).mockReturnValue({ ...data, mode: 'sample' });
  const { container, rerender } = render(<UploadPanel />);
  const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
  await user.upload(input, new File([''], salesResult.file_name));

  vi.mocked(useData).mockReturnValue(data);
  rerender(<UploadPanel />);

  expect(screen.getByRole('status')).toHaveTextContent('1개 파일을 반영했습니다 · 기준일 2026-11-29');
  expect(within(screen.getByRole('article')).getByText('반영됨')).toBeInTheDocument();
});

it('모두 반영에 실패하면 사유와 재시도 안내를, 열 이름이 다른 카드에는 빈 양식 안내도 표시한다', async () => {
  const user = userEvent.setup({ applyAccept: false });
  const excel = new File([''], '판매.xlsx');
  const unknown = new File([''], '열이름.csv');
  upload.mockResolvedValue([
    { file_name: excel.name, kind: null, rows: [], errors: [], file_error: FILE_ERRORS.notCsv },
    { file_name: unknown.name, kind: null, rows: [], errors: [], file_error: FILE_ERRORS.unknownKind },
  ]);
  const input = renderPanel();

  await user.upload(input, [excel, unknown]);

  expect(screen.getByRole('alert')).toHaveTextContent('반영한 파일이 없습니다');
  expect(screen.queryByRole('link', { name: '개요에서 확인 →' })).not.toBeInTheDocument();
  const [excelCard, unknownCard] = screen.getAllByRole('article');
  for (const card of [excelCard, unknownCard]) {
    expect(card).toHaveClass('border-red-200');
    expect(within(card).getByText('반영 안 됨')).toBeInTheDocument();
    expect(within(card).getByText('종류를 알 수 없음')).toBeInTheDocument();
    expect(within(card).getByText(retryHint)).toBeInTheDocument();
  }
  expect(within(excelCard).getByText(FILE_ERRORS.notCsv)).toBeInTheDocument();
  expect(within(excelCard).queryByText(templateHint)).not.toBeInTheDocument();
  expect(within(unknownCard).getByText(FILE_ERRORS.unknownKind)).toBeInTheDocument();
  expect(within(unknownCard).getByText(templateHint)).toBeInTheDocument();
});

it.each([
  { file_error: null, rows: salesResult.rows, badge: '반영됨' },
  { file_error: FILE_ERRORS.noValidRows, rows: [], badge: '반영 안 됨' },
])('오류 행은 $badge 카드에도 앞에서 20개만 표시한다', async ({ file_error, rows, badge }) => {
  const user = userEvent.setup();
  const message = 'units_ordered 값이 올바르지 않습니다';
  const errors = Array.from({ length: 25 }, (_, index) => ({ row: index + 2, message }));
  upload.mockResolvedValue([{ ...salesResult, file_error, rows, errors }]);
  const input = renderPanel();

  await user.upload(input, new File([''], salesResult.file_name));

  const card = within(screen.getByRole('article'));
  expect(card.getByText(badge)).toBeInTheDocument();
  expect(card.getAllByText(/^\d+행: /)).toHaveLength(20);
  expect(card.getByText(`2행: ${message}`)).toBeInTheDocument();
  expect(card.getByText(`21행: ${message}`)).toBeInTheDocument();
  expect(card.queryByText(`22행: ${message}`)).not.toBeInTheDocument();
  expect(card.getByText('외 5건')).toBeInTheDocument();
});

it('파일을 끌어오는 동안 영역을 강조하고 놓으면 업로드한다', async () => {
  const input = renderPanel();
  const dropArea = input.parentElement!;
  const file = new File([''], salesResult.file_name);
  const dataTransfer = { types: ['Files'], files: [file] };
  const dragOver = createEvent.dragOver(dropArea, { dataTransfer });

  fireEvent(dropArea, dragOver);
  expect(dragOver.defaultPrevented).toBe(true);
  expect(dropArea).toHaveClass('border-blue-700', 'bg-blue-50');
  fireEvent.dragLeave(dropArea, { dataTransfer });
  expect(dropArea).not.toHaveClass('bg-blue-50');

  fireEvent.dragOver(dropArea, { dataTransfer });
  fireEvent.drop(dropArea, { dataTransfer });

  expect(upload).toHaveBeenCalledExactlyOnceWith([file]);
  expect(dropArea).not.toHaveClass('bg-blue-50');
  expect(await screen.findByText('반영됨')).toBeInTheDocument();
});

it('읽는 동안 다른 선택과 드롭을 무시하고 끝나면 같은 파일을 다시 받을 수 있다', async () => {
  const user = userEvent.setup();
  const pending = Promise.withResolvers<ImportResult[]>();
  upload.mockReturnValueOnce(pending.promise);
  const input = renderPanel();
  const file = new File([''], salesResult.file_name);

  await user.upload(input, file);

  expect(screen.getByRole('button', { name: '읽는 중…' })).toBeDisabled();
  expect(screen.getByRole('status')).toHaveTextContent('읽는 중…');
  expect(input).toHaveValue('');
  const otherFile = new File([''], '다른.csv');
  await user.upload(input, otherFile);
  fireEvent.drop(input.parentElement!, { dataTransfer: { files: [otherFile] } });
  expect(upload).toHaveBeenCalledExactlyOnceWith([file]);

  await act(async () => pending.resolve([salesResult]));
  expect(screen.getByRole('button', { name: '파일 선택' })).toBeEnabled();
  await user.upload(input, file);
  expect(upload).toHaveBeenCalledTimes(2);
  expect(upload).toHaveBeenLastCalledWith([file]);
});

it('상품 마스터 없이 파일을 반영하면 필요한 데이터를 안내한다', async () => {
  const user = userEvent.setup();
  vi.mocked(useData).mockReturnValue({ ...data, dataset: { ...dataset, products: [] } });
  const input = renderPanel();

  await user.upload(input, new File([''], salesResult.file_name));

  expect(screen.getByText(productsWarning)).toBeInTheDocument();
});

it('기준일 없이 상품 마스터를 반영하면 기준일 자리에 대시를 표시한다', async () => {
  const user = userEvent.setup();
  vi.mocked(useData).mockReturnValue({ ...data, model: { ...model, base_date: null } });
  upload.mockResolvedValue([productsResult]);
  const input = renderPanel();

  await user.upload(input, new File([''], productsResult.file_name));

  expect(screen.getByRole('status')).toHaveTextContent('1개 파일을 반영했습니다 · 기준일 —');
});
