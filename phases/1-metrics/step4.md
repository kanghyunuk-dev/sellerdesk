# Step 4: dashboard

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/AGENTS.md`
- `/docs/ARCHITECTURE.md` (모듈 경계: `computeDashboard`는 화면이 부르는 **유일한 계산 진입점**)
- `/docs/DATA_SPEC.md` (데이터 규칙의 기준일·직전 완성 주, 계산 규칙의 확인 필요·주간 리포트·전주 대비·리포트 결론·3줄 요약·경고, 설정 기본값)
- `/docs/PRD.md` (근거 행 링크 규칙, 확인 필요 우선순위)
- `/src/types/index.ts` (`DashboardModel`, `WeeklyReport`, `ActionItem`, `Coverage`)
- `/src/lib/metrics/period.ts`, `/src/lib/metrics/fx.ts`, `/src/lib/metrics/sku.ts`, `/src/lib/metrics/reorder.ts`, `/src/lib/format.ts`

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

테스트를 먼저 쓰고 구현한다. 파일 세 개를 만든다.

### 1. `src/lib/metrics/settings.ts` (+ `settings.test.ts`)

```ts
export const DEFAULT_SETTINGS: Settings; // { fx_krw_per_usd: 1400, safety_days: 14, target_days: 60 }
```

### 2. `src/lib/metrics/summary.ts` (+ `summary.test.ts`)

`WeeklyReport`만 보고 문장을 만든다. 4-weekly-report phase의 엑셀도 이 함수를 그대로 쓴다.

```ts
export function reportHeadline(reorderCount: number, adLossCount: number, overdueCount: number): string;
export function summaryLines(report: WeeklyReport): string[]; // 항상 3줄
```

- `reportHeadline`: 합계 n > 0이면 `결정할 일 ${n}건 — 발주 ${a} · 광고 축소 ${b} · 쿠팡 미납 ${c}`, 0이면 `이번 주 결정할 일은 없습니다`.
- `summaryLines` (숫자는 `lib/format.ts` 함수로 표시):
  1. `지난주(${formatWeek(week)}) 매출 ${formatKrw(current.revenue_krw)}, 순이익 ${formatKrw(current.profit_krw)}(마진율 ${formatPercent(current.margin)}).` 뒤에, `previous`가 있으면 ` 전주 대비 매출 ${formatChangeRate(change.revenue_krw)}, 순이익 ${formatChangeRate(change.profit_krw)}.`, 없으면 ` 전주 데이터 없음.`
     - 예: `지난주(11/23~11/29) 매출 12,345,678원, 순이익 3,456,789원(마진율 28.0%). 전주 대비 매출 +12.3%, 순이익 −4.5%.`
  2. `reorder`가 비면 `발주가 필요한 SKU는 없습니다.` 아니면 첫 행(가장 급한 SKU)으로 `발주가 필요한 SKU는 ${n}개입니다. 가장 급한 SKU는 ${name ?? sku}(${품절이면 '품절', 아니면 `소진 예상 ${formatDays(days_of_cover)}`})입니다.`
  3. 광고 손실 수 l, 쿠팡 미납 수 o가 둘 다 0이면 `광고 손실 SKU와 쿠팡 미납은 없습니다.` 아니면 `광고 손실 SKU ${l > 0 ? `${l}개` : '없음'}, 쿠팡 미납 ${o > 0 ? `${o}건` : '없음'}입니다.`

### 3. `src/lib/metrics/dashboard.ts` (+ `dashboard.test.ts`)

```ts
export function computeDashboard(ds: Dataset, settings: Settings): DashboardModel;
```

순서대로 계산한다.

1. `base_date` = `amazon_sales.date`와 `amazon_ads.date` 중 가장 늦은 날. 둘 다 비면 `null`. (정산일·발주일·스냅샷일은 넣지 않는다)
2. `week` = `base_date`가 있으면 `lastCompleteWeek(base_date)`, 없으면 `null`. `prev_week = previousWeek(week)`.
3. "판매·광고 데이터가 있는 주" = 그 주 안에 `amazon_sales` 또는 `amazon_ads` 행이 하나라도 있다.
4. `reorder = computeReorder(ds, base_date, settings)`, `overdue = computeOverdue(ds, base_date)` (리포트 유무와 관계없이 계산).
5. `report`: `week`가 `null`이거나 `week`에 판매·광고 데이터가 없으면 `null`. 아니면:
   - `sku_rows = computeSkuRows(ds, week, fx)`, `current = computeKpis(sku_rows)`
   - `prev_week`에 판매·광고 데이터가 있으면 `previous = computeKpis(computeSkuRows(ds, prev_week, fx))`, `change = computeChange(current, previous)`. 없으면 둘 다 `null`
   - `reorder` = 4의 행 중 `stockout`·`risk` (순서 유지), `ad_loss` = `sku_rows` 중 `ad_status = 'loss'` (순서 유지), `overdue` = 4의 전부
   - `headline = reportHeadline(reorder.length, ad_loss.length, overdue.length)`
6. `sku_rows` = `report?.sku_rows ?? []`, `summary` = `report ? summaryLines(report) : []`
7. `actions` (이 순서로 이어 붙인다):
   - 품절(`kind 'stockout'`): `reorder` 중 `stockout`. `detail` = `재고 0개 · 일평균 수요 ${formatDecimal1(daily_demand)}개`, `href` = `/inventory#sku-${encodeURIComponent(sku)}`
   - 품절 위험(`'stockout_risk'`): `reorder` 중 `risk`(소진 빠른 순). `detail` = `소진 예상 ${formatDays(days_of_cover)} < 리드타임 ${lead_time_days}일 + 안전재고 ${settings.safety_days}일`, `href` = `/inventory#sku-…`
   - 광고 손실(`'ad_loss'`): `report.ad_loss`(리포트가 없으면 없음). `detail` = `acos`가 `null`이면 `광고 매출 없이 광고비 지출`, 아니면 `ACoS ${formatPercent(acos)} > 손익분기 ${formatPercent(break_even_acos)}`, `href` = `/sku#sku-${encodeURIComponent(sku)}`
   - 쿠팡 미납(`'coupang_overdue'`): `overdue` 전부. `detail` = `${po_id} · ${formatInt(shortfall_qty)}개 미입고 · ${days_overdue}일 지연`, `href` = `/inventory#po-${encodeURIComponent(po_id)}`
   - `title` = 상품명, 없으면 SKU. `sku`는 SKU.
8. `warnings` (문자열 배열, 이 순서):
   - 상품 마스터가 비어 있으면 `마진 계산에는 상품 마스터가 필요합니다` 하나만 넣고 아래 둘은 건너뛴다.
   - 리포트가 있으면: `sku_rows` 중 `name`이 `null`인 SKU들 → `상품 마스터에 없는 SKU: ${sku들을 ', '로}`
   - 리포트가 있으면: `findMissingCostFields(ds, week)`의 각 항목 → `${sku}: ${fields.join(', ')} 값이 비어 있어 순이익을 계산하지 않았습니다`
9. `coverage`: 종류별 `rows`(행 수)와 날짜 범위(`start` 최소, `end` 최대). 날짜 필드: `amazon_sales.date`, `amazon_ads.date`, `amazon_settlement.posted_date`, `inventory.snapshot_date`, `coupang_po.expected_date`. `products`와 행이 없는 종류는 `start`·`end` `null`.
10. `trend = []`, `settlement = []`. (추세 차트와 정산 요약은 6순위 phase에서 채운다)

### 테스트 (반드시 포함)

작은 fixture를 손으로 만들어 쓴다(샘플 생성기는 다음 step이라 아직 없다).

- `DEFAULT_SETTINGS` 값
- `reportHeadline`: n > 0, n = 0
- `summaryLines`: 세 줄 각각의 두 갈래(전주 있음/없음, 발주 있음(품절·위험)/없음, 광고 손실·미납 조합 3가지)
- `computeDashboard`:
  - 기준일 = 판매·광고 중 늦은 날(재고·발주 날짜가 더 늦어도 무시), 기준일 `2026-11-29` → `week` 11-23~11-29
  - 판매·광고 없음 → `base_date null`, `week null`, `report null`, `summary []`, `actions`에 광고 손실·미납 없음
  - 기준일이 `2026-11-28`(토)이고 데이터가 `2026-11-25`부터만 있음 → `report null`
  - 전주 데이터 없음 → `previous null`, `change null`
  - `actions` 순서(품절 → 위험 → 광고 손실 → 미납)와 `detail`·`href` 문자열, SKU에 `/`가 있으면 `href`가 인코딩됨
  - `warnings` 세 종류
  - `coverage`

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # settings·summary·dashboard 테스트 포함 전체 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가?
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가?
3. 결과에 따라 `phases/1-metrics/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"` (내보낸 함수·상수 이름과 파일 경로 포함)
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 추세(`trend`)와 정산 요약(`settlement`)을 계산하지 마라. 이유: 6순위 기능이고 그 phase에서 테스트와 함께 만든다.
- 설정 검증(범위 체크) 함수를 만들지 마라. 이유: 설정 변경은 4순위 phase에서 만든다.
- 위 문구를 바꾸거나 다른 문구를 더하지 마라. 이유: 화면, 엑셀, 메신저용 글이 같은 문장을 쓴다 (PRD F3).
- `sku.ts`, `reorder.ts`, `format.ts`의 동작을 바꾸지 마라. 이유: 이전 step에서 테스트로 고정했다. 함수가 더 필요하면 기존 테스트를 유지한 채 추가만 한다.
- 기존 테스트를 깨뜨리지 마라
