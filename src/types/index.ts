export type FileKind =
  | 'products'
  | 'amazon_sales'
  | 'amazon_ads'
  | 'amazon_settlement'
  | 'inventory'
  | 'coupang_po';

// 필드명은 표준 CSV 양식의 열 이름과 같다. 날짜는 YYYY-MM-DD 문자열이다.
export interface Product {
  sku: string;
  name: string;
  unit_cost_krw: number | null;
  amazon_landing_cost_krw: number | null;
  coupang_inbound_cost_krw: number | null;
  lead_time_days: number | null;
  moq: number | null;
  amazon_referral_rate: number | null;
  amazon_fba_fee_usd: number | null;
  coupang_supply_price_krw: number | null;
}

export interface AmazonSale {
  date: string;
  sku: string;
  units_ordered: number;
  ordered_product_sales_usd: number;
}

export interface AmazonAd {
  date: string;
  sku: string;
  spend_usd: number;
  sales_usd: number;
}

export type SettlementAmountType = 'sales' | 'referral_fee' | 'fba_fee' | 'refund' | 'other';

export interface SettlementLine {
  settlement_id: string;
  posted_date: string;
  sku: string | null;
  amount_type: SettlementAmountType;
  amount_usd: number;
}

export interface InventorySnapshot {
  snapshot_date: string;
  sku: string;
  available: number;
  inbound: number;
}

export interface CoupangPO {
  po_id: string;
  sku: string;
  confirmed_qty: number;
  received_qty: number;
  expected_date: string;
  received_date: string | null;
}

export interface RecordByKind {
  products: Product;
  amazon_sales: AmazonSale;
  amazon_ads: AmazonAd;
  amazon_settlement: SettlementLine;
  inventory: InventorySnapshot;
  coupang_po: CoupangPO;
}

export type AnyRecord = RecordByKind[FileKind];
export type Dataset = { [K in FileKind]: RecordByKind[K][] };

export interface Settings {
  fx_krw_per_usd: number;
  safety_days: number;
  target_days: number;
}

// 시작일과 종료일을 모두 포함한다.
export interface DateRange {
  start: string;
  end: string;
}

export interface ImportResult {
  file_name: string;
  kind: FileKind | null;
  rows: AnyRecord[];
  errors: { row: number; message: string }[];
  file_error: string | null;
}

export type AdStatus = 'none' | 'ok' | 'loss';

export interface SkuRow {
  sku: string;
  name: string | null; // 상품 마스터에 없으면 null
  amazon_sales_usd: number;
  amazon_revenue_krw: number;
  coupang_revenue_krw: number | null; // 입고가 있는데 공급가가 비면 null
  revenue_krw: number;
  ad_spend_usd: number;
  ad_spend_krw: number;
  ad_sales_usd: number;
  amazon_profit_krw: number | null;
  coupang_profit_krw: number | null;
  profit_krw: number | null;
  margin: number | null;
  acos: number | null;
  break_even_acos: number | null;
  ad_status: AdStatus | null;
}

export type ReorderStatus = 'stockout' | 'risk' | 'no_lead_time' | 'ok' | 'no_demand';

export interface ReorderRow {
  sku: string;
  name: string | null;
  available: number;
  inbound: number;
  stock: number;
  daily_demand: number;
  days_of_cover: number | null;
  lead_time_days: number | null;
  threshold_days: number | null;
  moq: number | null;
  suggested_qty: number | null;
  status: ReorderStatus;
}

export interface OverdueRow {
  po_id: string;
  sku: string;
  name: string | null;
  expected_date: string;
  confirmed_qty: number;
  received_qty: number;
  shortfall_qty: number;
  days_overdue: number;
}

export interface SettlementSummaryRow {
  settlement_id: string;
  start: string;
  end: string;
  sales_usd: number;
  fees_usd: number;
  refund_usd: number;
  other_usd: number;
  total_usd: number;
}

export type ActionKind = 'stockout' | 'stockout_risk' | 'ad_loss' | 'coupang_overdue';

export interface ActionItem {
  kind: ActionKind;
  sku: string;
  name: string | null;
  detail: string;
  href: string;
}

export interface Kpis {
  revenue_krw: number;
  amazon_revenue_krw: number;
  coupang_revenue_krw: number;
  profit_krw: number | null;
  amazon_profit_krw: number | null;
  margin: number | null;
  ad_spend_krw: number;
}

export interface KpiChange {
  revenue_krw: number | null;
  profit_krw: number | null;
  margin_pp: number | null;
  ad_spend_krw: number | null;
}

export interface WeeklyReport {
  week: DateRange;
  prev_week: DateRange;
  headline: string;
  current: Kpis;
  previous: Kpis | null;
  change: KpiChange | null;
  reorder: ReorderRow[];
  ad_loss: SkuRow[];
  overdue: OverdueRow[];
  sku_rows: SkuRow[];
  prev_sku_rows: SkuRow[];
}

export type DecisionKind = 'reorder' | 'ad_cut' | 'overdue';

export interface DecisionItem {
  kind: DecisionKind;
  sku: string;
  name: string | null;
  text: string;
  href: string;
}

export interface TrendPoint {
  week_start: string;
  revenue_krw: number;
  amazon_revenue_krw: number;
  coupang_revenue_krw: number;
  profit_krw: number | null;
}

export type Coverage = Record<FileKind, { rows: number; start: string | null; end: string | null }>;

export interface DashboardModel {
  base_date: string | null;
  week: DateRange | null;
  report: WeeklyReport | null;
  summary: string[];
  trend: TrendPoint[];
  sku_rows: SkuRow[];
  settlement: SettlementSummaryRow[];
  reorder: ReorderRow[];
  overdue: OverdueRow[];
  actions: ActionItem[];
  warnings: string[];
  coverage: Coverage;
}

export interface AiInput {
  week: string;
  prev_week: string;
  kpis: {
    label: '매출' | '아마존 매출' | '쿠팡 매출' | '순이익' | '마진율' | '광고비';
    current: string;
    previous: string;
    change: string;
  }[];
  trend: { week: string; revenue: string; amazon_revenue: string; coupang_revenue: string; profit: string }[];
  movers: {
    sku: string;
    profit_change: string;
    revenue: string;
    prev_revenue: string;
    revenue_change: string;
    profit: string;
    prev_profit: string;
    margin: string;
    prev_margin: string;
    amazon_revenue: string;
    coupang_revenue: string;
    ad_spend: string;
    prev_ad_spend: string;
    acos: string;
    break_even_acos: string;
    amazon_profit_change: string;
    coupang_profit_change: string;
  }[];
  actions: AiAction[];
  coupang_weeks: string;
}

export type AiAction =
  | {
    kind: '발주';
    sku: string;
    status: '품절' | '품절 위험';
    available: string;
    inbound: string;
    daily_demand: string;
    days_of_cover: string;
    lead_time: string;
    suggested_qty: string;
    stockout_outlook: string;
  }
  | {
    kind: '광고 축소';
    sku: string;
    acos: string;
    break_even_acos: string;
    ad_spend: string;
    prev_ad_spend: string;
    ad_loss: string;
    revenue_change: string;
    margin: string;
  }
  | {
    kind: '쿠팡 미납';
    sku: string;
    expected_date: string;
    confirmed_qty: string;
    received_qty: string;
    shortfall_qty: string;
    days_overdue: string;
  };
