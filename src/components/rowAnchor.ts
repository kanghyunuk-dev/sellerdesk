export const HIGHLIGHT_ROW_CLASS = 'bg-blue-50';
export const HIGHLIGHT_CELL_CLASS = 'shadow-[inset_3px_0_0_#1d4ed8]';

export function skuRowId(sku: string): string {
  return `sku-${encodeURIComponent(sku)}`;
}

export function poRowId(poId: string): string {
  return `po-${encodeURIComponent(poId)}`;
}
