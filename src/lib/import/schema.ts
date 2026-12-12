import type { FileKind } from '@/types';

export const FILE_KINDS: readonly FileKind[] = [
  'products',
  'amazon_sales',
  'amazon_ads',
  'amazon_settlement',
  'inventory',
  'coupang_po',
];

export const FILE_KIND_LABELS: Readonly<Record<FileKind, string>> = {
  products: '상품 마스터',
  amazon_sales: '아마존 판매',
  amazon_ads: '아마존 광고',
  amazon_settlement: '아마존 정산',
  inventory: '재고',
  coupang_po: '쿠팡 발주·입고',
};

export type ValueType = 'text' | 'int' | 'money' | 'signed_money' | 'rate' | 'date' | 'amount_type';

export interface ColumnSpec {
  name: string;
  type: ValueType;
  required: boolean;
}

export const COLUMNS: Readonly<Record<FileKind, readonly ColumnSpec[]>> = {
  products: [
    { name: 'sku', type: 'text', required: true },
    { name: 'name', type: 'text', required: true },
    { name: 'unit_cost_krw', type: 'money', required: false },
    { name: 'amazon_landing_cost_krw', type: 'money', required: false },
    { name: 'coupang_inbound_cost_krw', type: 'money', required: false },
    { name: 'lead_time_days', type: 'int', required: false },
    { name: 'moq', type: 'int', required: false },
    { name: 'amazon_referral_rate', type: 'rate', required: false },
    { name: 'amazon_fba_fee_usd', type: 'money', required: false },
    { name: 'coupang_supply_price_krw', type: 'money', required: false },
  ],
  amazon_sales: [
    { name: 'date', type: 'date', required: true },
    { name: 'sku', type: 'text', required: true },
    { name: 'units_ordered', type: 'int', required: true },
    { name: 'ordered_product_sales_usd', type: 'money', required: true },
  ],
  amazon_ads: [
    { name: 'date', type: 'date', required: true },
    { name: 'sku', type: 'text', required: true },
    { name: 'spend_usd', type: 'money', required: true },
    { name: 'sales_usd', type: 'money', required: true },
  ],
  amazon_settlement: [
    { name: 'settlement_id', type: 'text', required: true },
    { name: 'posted_date', type: 'date', required: true },
    { name: 'sku', type: 'text', required: false },
    { name: 'amount_type', type: 'amount_type', required: true },
    { name: 'amount_usd', type: 'signed_money', required: true },
  ],
  inventory: [
    { name: 'snapshot_date', type: 'date', required: true },
    { name: 'sku', type: 'text', required: true },
    { name: 'available', type: 'int', required: true },
    { name: 'inbound', type: 'int', required: true },
  ],
  coupang_po: [
    { name: 'po_id', type: 'text', required: true },
    { name: 'sku', type: 'text', required: true },
    { name: 'confirmed_qty', type: 'int', required: true },
    { name: 'received_qty', type: 'int', required: true },
    { name: 'expected_date', type: 'date', required: true },
    { name: 'received_date', type: 'date', required: false },
  ],
};
