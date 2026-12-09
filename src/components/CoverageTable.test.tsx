// @vitest-environment jsdom

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { emptyDataset } from '@/lib/import/apply';
import { FILE_KIND_LABELS, FILE_KINDS } from '@/lib/import/schema';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { templateCsv, toCsv } from '@/lib/sample/csv';
import { generateSample } from '@/lib/sample/generate';
import { CoverageTable } from './CoverageTable';
import { downloadFile } from './downloadFile';

vi.mock('./downloadFile');
vi.mock('@/lib/sample/generate', { spy: true });

const sample = generateSample();
const { coverage } = computeDashboard(sample, DEFAULT_SETTINGS);
const csvType = 'text/csv;charset=utf-8';

beforeEach(() => {
  vi.clearAllMocks();
});

it('샘플의 6종을 양식 순서대로 표시하고 행 수와 기간을 보여 준다', () => {
  render(<CoverageTable coverage={coverage} />);

  expect(screen.getAllByRole('columnheader').map((header) => header.textContent))
    .toEqual(['종류', '행 수', '기간', '내려받기']);
  const [, ...rows] = screen.getAllByRole('row');
  expect(rows).toHaveLength(6);
  expect(rows.map((row) => within(row).getByRole('rowheader').textContent))
    .toEqual(FILE_KINDS.map((kind) => FILE_KIND_LABELS[kind]));

  const [products, sales] = rows;
  const salesCells = within(sales).getAllByRole('cell');
  expect(salesCells[0]).toHaveTextContent(sample.amazon_sales.length.toLocaleString('en-US'));
  expect(salesCells[1]).toHaveTextContent('2026-09-01 ~ 2026-11-29');
  expect(within(products).getAllByRole('cell')[1]).toHaveTextContent('—');
});

it('상품 마스터만 있을 때 다른 5종의 행 수를 보조 색으로 표시한다', () => {
  const dataset = { ...emptyDataset(), products: sample.products };
  render(<CoverageTable coverage={computeDashboard(dataset, DEFAULT_SETTINGS).coverage} />);

  const [, products, ...emptyRows] = screen.getAllByRole('row');
  expect(within(products).getAllByRole('cell')[0]).toHaveTextContent(String(sample.products.length));
  expect(emptyRows).toHaveLength(5);
  for (const row of emptyRows) {
    const [count, period] = within(row).getAllByRole('cell');
    expect(count).toHaveTextContent('없음');
    expect(count).toHaveClass('text-neutral-500');
    expect(period).toHaveTextContent('—');
  }
});

it('6종 모두 종류를 읽어 주는 빈 양식과 샘플 CSV 버튼을 갖는다', () => {
  render(<CoverageTable coverage={coverage} />);

  expect(screen.getAllByRole('button')).toHaveLength(12);
  for (const kind of FILE_KINDS) {
    const label = FILE_KIND_LABELS[kind];
    expect(screen.getByRole('button', { name: `${label} 빈 양식 내려받기` })).toHaveAttribute('type', 'button');
    expect(screen.getByRole('button', { name: `${label} 샘플 CSV 내려받기` })).toHaveAttribute('type', 'button');
  }
});

it('아마존 판매 빈 양식 버튼으로 빈 양식 CSV를 내려받는다', async () => {
  const user = userEvent.setup();
  render(<CoverageTable coverage={coverage} />);

  await user.click(screen.getByRole('button', { name: '아마존 판매 빈 양식 내려받기' }));

  expect(downloadFile).toHaveBeenCalledExactlyOnceWith(
    'SellerDesk_빈양식_amazon_sales.csv', templateCsv('amazon_sales'), csvType,
  );
});

it('상품 마스터 샘플 버튼을 누를 때 샘플을 생성하고 CSV를 내려받는다', async () => {
  const user = userEvent.setup();
  render(<CoverageTable coverage={coverage} />);
  expect(generateSample).not.toHaveBeenCalled();

  await user.click(screen.getByRole('button', { name: '상품 마스터 샘플 CSV 내려받기' }));

  expect(generateSample).toHaveBeenCalledTimes(1);
  expect(downloadFile).toHaveBeenCalledExactlyOnceWith(
    'SellerDesk_샘플_products.csv', toCsv('products', sample.products), csvType,
  );
});
