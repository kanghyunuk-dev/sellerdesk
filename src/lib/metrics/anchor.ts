export function skuRowId(sku: string): string {
  return `sku-${encodeURIComponent(sku)}`;
}

export function poRowId(poId: string): string {
  return `po-${encodeURIComponent(poId)}`;
}
