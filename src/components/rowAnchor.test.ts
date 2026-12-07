// @vitest-environment jsdom

import { expect, it } from 'vitest';
import { HIGHLIGHT_CELL_CLASS, HIGHLIGHT_ROW_CLASS, poRowId, skuRowId } from './rowAnchor';

it('SKU와 발주 번호를 인코딩해 링크의 해시와 같은 행 ID를 만든다', () => {
  expect(skuRowId('A/1')).toBe('sku-A%2F1');
  expect(poRowId('PO 7')).toBe('po-PO%207');
});

it('강조 행의 파란 배경과 첫 칸의 파란 선 클래스를 제공한다', () => {
  expect(HIGHLIGHT_ROW_CLASS).toBe('bg-blue-50');
  expect(HIGHLIGHT_CELL_CLASS).toBe('shadow-[inset_3px_0_0_#1d4ed8]');
});
