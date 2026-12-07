# Step 1: domain-types

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/AGENTS.md`
- `/docs/ARCHITECTURE.md` (**타입** 섹션)
- `/docs/DATA_SPEC.md` (표준 양식 6종의 컬럼과 값 타입)
- `/tsconfig.json`, `/eslint.config.mjs`, `/vitest.config.mts` (이전 step에서 만든 설정)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

`src/types/index.ts`에 도메인 타입을 모두 정의한다. 값(상수, 함수)은 넣지 않고 `export type` / `export interface`만 쓴다. 필드는 snake_case다.

아래 정의를 그대로 따른다. 이름과 필드를 바꾸지 마라. 이후 phase의 step 파일이 이 이름을 쓴다.

```ts
export type FileKind = 'products' | 'amazon_sales' | 'amazon_ads' | 'amazon_settlement' | 'inventory' | 'coupang_po';

// 레코드: 필드명은 DATA_SPEC 양식의 컬럼명과 같다. 선택 컬럼(?)은 T | null. 날짜는 'YYYY-MM-DD' 문자열.
export interface Product {
  sku: string; name: string;
  unit_cost_krw: number | null; amazon_landing_cost_krw: number | null; coupang_inbound_cost_krw: number | null;
  lead_time_days: number | null; moq: number | null;
  amazon_referral_rate: number | null; amazon_fba_fee_usd: number | null; coupang_supply_price_krw: number | null;
}
export interface AmazonSale { date: string; sku: string; units_ordered: number; ordered_product_sales_usd: number }
export interface AmazonAd { date: string; sku: string; spend_usd: number; sales_usd: number }
export type SettlementAmountType = 'sales' | 'referral_fee' | 'fba_fee' | 'refund' | 'other';
export interface SettlementLine { settlement_id: string; posted_date: string; sku: string | null; amount_type: SettlementAmountType; amount_usd: number }
export interface InventorySnapshot { snapshot_date: string; sku: string; available: number; inbound: number }
export interface CoupangPO { po_id: string; sku: string; confirmed_qty: number; received_qty: number; expected_date: string; received_date: string | null }

export interface RecordByKind {
  products: Product; amazon_sales: AmazonSale; amazon_ads: AmazonAd;
  amazon_settlement: SettlementLine; inventory: InventorySnapshot; coupang_po: CoupangPO;
}
export type AnyRecord = RecordByKind[FileKind];
export type Dataset = { [K in FileKind]: RecordByKind[K][] };

export interface Settings { fx_krw_per_usd: number; safety_days: number; target_days: number }
export interface DateRange { start: string; end: string } // 양 끝 포함

export interface ImportResult {
  file_name: string; kind: FileKind | null; rows: AnyRecord[];
  errors: { row: number; message: string }[]; file_error: string | null;
}

export type AdStatus = 'none' | 'ok' | 'loss';
export interface SkuRow {
  sku: string; name: string | null;              // 상품 마스터에 없으면 null
  amazon_sales_usd: number; amazon_revenue_krw: number;
  coupang_revenue_krw: number | null;            // 입고가 있는데 공급가가 비면 null
  revenue_krw: number;
  ad_spend_usd: number; ad_spend_krw: number; ad_sales_usd: number;
  profit_krw: number | null; margin: number | null;
  acos: number | null; break_even_acos: number | null;
  ad_status: AdStatus | null;
}

export type ReorderStatus = 'stockout' | 'risk' | 'ok' | 'no_demand';
export interface ReorderRow {
  sku: string; name: string | null;
  available: number; inbound: number; stock: number;
  daily_demand: number; days_of_cover: number | null;
  lead_time_days: number | null; threshold_days: number | null;
  moq: number | null; suggested_qty: number | null;
  status: ReorderStatus;
}
export interface OverdueRow {
  po_id: string; sku: string; name: string | null;
  expected_date: string; confirmed_qty: number; received_qty: number;
  shortfall_qty: number; days_overdue: number;
}
export interface SettlementSummaryRow {
  settlement_id: string; start: string; end: string;
  sales_usd: number; fees_usd: number; refund_usd: number; other_usd: number; total_usd: number;
}

export type ActionKind = 'stockout' | 'stockout_risk' | 'ad_loss' | 'coupang_overdue';
export interface ActionItem { kind: ActionKind; sku: string; title: string; detail: string; href: string }

export interface Kpis {
  revenue_krw: number; amazon_revenue_krw: number; coupang_revenue_krw: number;
  profit_krw: number | null; margin: number | null; ad_spend_krw: number;
}
export interface KpiChange { revenue_krw: number | null; profit_krw: number | null; margin_pp: number | null; ad_spend_krw: number | null }

export interface WeeklyReport {
  week: DateRange; prev_week: DateRange; headline: string;
  current: Kpis; previous: Kpis | null; change: KpiChange | null;
  reorder: ReorderRow[]; ad_loss: SkuRow[]; overdue: OverdueRow[]; sku_rows: SkuRow[];
}

export interface TrendPoint { week_start: string; revenue_krw: number; profit_krw: number | null }
export type Coverage = Record<FileKind, { rows: number; start: string | null; end: string | null }>;

export interface DashboardModel {
  base_date: string | null; week: DateRange | null;
  report: WeeklyReport | null; summary: string[]; trend: TrendPoint[];
  sku_rows: SkuRow[]; settlement: SettlementSummaryRow[];
  reorder: ReorderRow[]; overdue: OverdueRow[]; actions: ActionItem[];
  warnings: string[]; coverage: Coverage;
}

export interface AiInput {
  week: DateRange; current: Kpis; previous: Kpis | null;
  reorder: { sku: string; days_of_cover: number | null; lead_time_days: number | null; suggested_qty: number | null }[];
  ad_loss: { sku: string; acos: number | null; break_even_acos: number | null; ad_spend_usd: number }[];
  overdue: { sku: string; shortfall_qty: number; days_overdue: number }[];
}
```

필드마다 한 줄 주석을 달아도 된다(한국어). 타입 이름과 필드 구성은 바꾸지 않는다.

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음 (타입 검사 포함)
npm run test    # 기존 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/types/index.ts` 하나)
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙(금액 필드의 통화 접미사, 날짜는 문자열)을 위반하지 않았는가?
3. 결과에 따라 `phases/0-setup/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `src/types/index.ts`에 상수, 함수, 기본값을 넣지 마라. 이유: 타입 폴더는 테스트 없이 쓸 수 있는 예외라서, 로직이 들어가면 TDD를 우회하게 된다.
- 위 정의에 없는 타입이나 필드를 더하지 마라. 이유: 문서(ARCHITECTURE.md)에 없는 구조가 생긴다.
- 날짜에 `Date` 타입을 쓰지 마라. 이유: 날짜는 `YYYY-MM-DD` 문자열이다 (AGENTS.md).
- 기존 테스트를 깨뜨리지 마라
