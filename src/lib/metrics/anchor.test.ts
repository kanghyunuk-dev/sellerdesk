import { expect, it } from 'vitest';
import { poRowId, skuRowId } from './anchor';

it('SKU와 발주 번호를 인코딩해 링크의 해시와 같은 행 ID를 만든다', () => {
  expect(skuRowId('A/1')).toBe('sku-A%2F1');
  expect(poRowId('PO 7')).toBe('po-PO%207');
});
