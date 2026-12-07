# Step 2: sku-metrics

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/AGENTS.md` (CRITICAL: 0으로 나누면 `null`, SKU 키 집계는 `Map`, KRW 환산은 `toKrw`로만)
- `/docs/DATA_SPEC.md` (**계산 규칙**, **경계값**, **예시** 표 — 이 step의 기준이다)
- `/docs/ADR.md` (ADR-008, ADR-013)
- `/docs/ARCHITECTURE.md`
- `/src/types/index.ts` (`Dataset`, `SkuRow`, `Kpis`, `KpiChange`, `DateRange`)
- `/src/lib/metrics/period.ts` (`inRange`), `/src/lib/metrics/fx.ts` (`toKrw`)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

테스트(`src/lib/metrics/sku.test.ts`)를 먼저 쓰고 `src/lib/metrics/sku.ts`를 구현한다.

```ts
export function computeSkuRows(ds: Dataset, week: DateRange, fx: number): SkuRow[];
export function computeKpis(rows: SkuRow[]): Kpis;
export function computeChange(current: Kpis, previous: Kpis): KpiChange;
export function findMissingCostFields(ds: Dataset, week: DateRange): { sku: string; fields: string[] }[];
```

### `computeSkuRows` — 한 주(양 끝 포함)의 SKU별 성과

SKU별로 그 주의 값을 모은다(`Map<string, …>` 사용):
- 아마존 판매: `units` = Σ `units_ordered`, `sales` = Σ `ordered_product_sales_usd` (`date`가 주 안)
- 아마존 광고: `spend` = Σ `spend_usd`, `adSales` = Σ `sales_usd` (`date`가 주 안)
- 쿠팡 입고: `cpQty` = Σ `received_qty` (`received_date`가 `null`이 아니고 주 안)

대상 SKU = 상품 마스터의 모든 SKU ∪ 그 주에 위 값이 하나라도 있는 SKU. 상품 마스터에 없으면 `name = null`이고 수수료·원가는 비어 있는 것으로 본다.

필드 계산 (DATA_SPEC과 같다):
- `amazon_sales_usd = sales`, `amazon_revenue_krw = toKrw(sales, fx)`
- `ad_spend_usd = spend`, `ad_spend_krw = toKrw(spend, fx)`, `ad_sales_usd = adSales`
- 수수료(USD) = `sales × amazon_referral_rate + units × amazon_fba_fee_usd`. 둘 중 하나라도 비면 `null`
- 아마존 원가(1개, 원) = `unit_cost_krw + (amazon_landing_cost_krw ?? 0)`. 공장 단가가 비면 `null`
- 아마존 이익: `sales`·`units`·`spend`가 모두 0이면 `0`(수수료·원가가 비어도). 아니면 수수료나 원가가 `null`이면 `null`, 그 밖에는 `toKrw(sales − 수수료 − spend, fx) − 원가 × units`
  - **달러를 먼저 합친 뒤 한 번만 `toKrw`한다.** 판매액, 수수료, 광고비를 따로 환산해 빼지 않는다(반올림 결과가 달라진다).
- 쿠팡: `cpQty = 0`이면 매출·이익 `0`. 아니면 공급가가 비면 매출·이익 `null`. 공급가가 있으면 매출 = `공급가 × cpQty`, 이익 = 공장 단가가 비면 `null`, 아니면 `(공급가 − unit_cost_krw − (coupang_inbound_cost_krw ?? 0)) × cpQty`
- `revenue_krw = amazon_revenue_krw + (coupang_revenue_krw ?? 0)`
- `profit_krw` = 아마존 이익 + 쿠팡 이익. 하나라도 `null`이면 `null`
- `margin = profit_krw ÷ revenue_krw`. `profit_krw`가 `null`이거나 `revenue_krw`가 0이면 `null`
- `acos = spend ÷ adSales`. `spend`나 `adSales`가 0이면 `null`
- `break_even_acos = (toKrw(sales − 수수료, fx) − 원가 × units) ÷ toKrw(sales, fx)`. `sales`가 0이거나 수수료·원가가 `null`이거나 분모가 0이면 `null`
- `ad_status` (위에서부터 처음 맞는 것):
  1. `spend = 0` → `'none'`
  2. `adSales = 0` → `'loss'`
  3. `break_even_acos`가 `null` → `null`
  4. `break_even_acos ≤ 0` 또는 `acos > break_even_acos` → `'loss'`
  5. 그 밖 → `'ok'`

정렬: `revenue_krw` 내림차순, 같으면 `sku` 오름차순.

### `computeKpis(rows)`

- `revenue_krw`, `amazon_revenue_krw`, `ad_spend_krw` = 행의 합
- `coupang_revenue_krw` = `null`이 아닌 행의 합
- `profit_krw` = `null`이 아닌 행의 합. 모든 행이 `null`이면(또는 행이 없으면) `null`
- `margin = profit_krw ÷ revenue_krw` (`null`이거나 0이면 `null`)

### `computeChange(current, previous)` — 전주 대비

- `revenue_krw`, `profit_krw`, `ad_spend_krw`: `(이번 주 − 전주) ÷ |전주|`. 전주 값이 0이거나 어느 한쪽이 `null`이면 `null`
- `margin_pp`: `current.margin − previous.margin` (어느 한쪽이 `null`이면 `null`)

### `findMissingCostFields(ds, week)` — 경고용

상품 마스터에 있는 SKU 중 그 주에 계산에 필요한 값이 빈 SKU를 `sku` 오름차순으로 돌려준다. `fields`는 아래 순서의 라벨이다(해당하는 것만).
1. `'공장 단가'`: `unit_cost_krw`가 비었고 그 주 `units > 0` 또는 `cpQty > 0`
2. `'수수료율·FBA 수수료'`: `amazon_referral_rate`나 `amazon_fba_fee_usd`가 비었고 `units > 0` 또는 `sales > 0`
3. `'쿠팡 공급가'`: `coupang_supply_price_krw`가 비었고 `cpQty > 0`

### 테스트 (반드시 포함)

- **DATA_SPEC 예시** (환율 1,400): 상품 `unit_cost_krw 4500`, `amazon_landing_cost_krw 1500`, `amazon_referral_rate 0.15`, `amazon_fba_fee_usd 3.5`. 한 주 판매 100개·$1,999(여러 날짜 행으로 나눠도 된다), 광고비 $300·광고 매출 $600.
  - `amazon_revenue_krw = 2798600`, `ad_spend_krw = 420000`, `profit_krw = 868810`
  - `margin ≈ 0.31045`(`toBeCloseTo(868810 / 2798600, 6)`), `break_even_acos ≈ 1288810 / 2798600`, `acos = 0.5`, `ad_status = 'loss'`
- 쿠팡: 공급가 12,000, 공장 단가 4,500, 쿠팡 운송 800, 주 안에 입고 50개 → 매출 600,000, 이익 335,000. 입고일이 주 밖이거나 `null`이면 0
- 경계값 표의 각 행: 매출 0 → `margin`·`break_even_acos` `null` / 광고비 0 → `acos null`, `'none'` / 광고비 > 0, 광고 매출 0 → `acos null`, `'loss'` / 손익분기 ≤ 0 → `'loss'` / 손익분기 `null`(공장 단가 없음) → `ad_status null`
- 상품 마스터에 없는 SKU → `name null`, `profit_krw null`
- 판매·광고가 없는 마스터 SKU → 아마존 이익 0, `ad_status 'none'`
- 쿠팡 공급가 없음 → `coupang_revenue_krw null`, `revenue_krw`는 아마존 매출만, `profit_krw null`
- 정렬 순서, `computeKpis`(null 이익 제외 합, 전부 null이면 null), `computeChange`(전주 0 → null, 음수 전주는 절댓값으로 나눔: 이번 주 −50, 전주 −100 → +0.5), `findMissingCostFields`

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # sku 테스트 포함 전체 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가?
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙(0 나누기 `null`, `Map`, `toKrw`)을 위반하지 않았는가?
3. 결과에 따라 `phases/1-metrics/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"` (내보낸 함수 이름 포함)
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `amount_usd` 같은 정산 데이터(`amazon_settlement`)를 이익 계산에 쓰지 마라. 이유: 수수료는 상품 마스터 값으로만 계산한다 (ADR-013), 환불은 넣지 않는다 (ADR-008).
- SKU별 집계에 일반 객체(`{}`)를 키 맵으로 쓰지 마라. 이유: SKU가 `__proto__` 같은 값이면 깨진다 (AGENTS.md CRITICAL).
- `x * fx`처럼 직접 환산하지 마라. 이유: KRW 환산은 `toKrw`로만 한다 (AGENTS.md CRITICAL).
- 결과를 표시용 문자열로 만들지 마라. 이유: 이 step은 숫자 계산만 한다. 문구는 dashboard step에서 만든다.
- 기존 테스트를 깨뜨리지 마라
