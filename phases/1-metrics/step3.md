# Step 3: reorder-metrics

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/AGENTS.md` (CRITICAL: 0으로 나누면 `null`, SKU 키 집계는 `Map`, 날짜는 `period.ts`로만)
- `/docs/DATA_SPEC.md` (**계산 규칙**의 일평균 수요·재고·발주 추천·재고 상태·쿠팡 미납, **경계값**, **예시**의 발주)
- `/docs/ADR.md` (ADR-009)
- `/src/types/index.ts` (`Dataset`, `Settings`, `ReorderRow`, `OverdueRow`)
- `/src/lib/metrics/period.ts` (`addDays`, `diffDays`, `inRange`)
- `/src/lib/metrics/sku.ts` (같은 폴더의 기존 계산 스타일)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

테스트(`src/lib/metrics/reorder.test.ts`)를 먼저 쓰고 `src/lib/metrics/reorder.ts`를 구현한다.

```ts
export function computeReorder(ds: Dataset, baseDate: string | null, settings: Settings): ReorderRow[];
export function computeOverdue(ds: Dataset, baseDate: string | null): OverdueRow[];
```

### `computeReorder`

- **재고**: 재고 파일 전체에서 가장 늦은 `snapshot_date`를 찾고, 그 날짜의 행만 SKU별로 더한다(창고·FBA 행이 따로 있어도 더한다). `available`, `inbound`, `stock = available + inbound`. 재고 행이 없으면 `[]`.
- **대상 SKU**: 가장 최근 스냅샷에 있는 SKU만. `name`, `lead_time_days`, `moq`는 상품 마스터에서 가져오고 없으면 `null`.
- **일평균 수요**: 기준일 포함 28일(`addDays(baseDate, -27)` ~ `baseDate`) 동안의 (아마존 `units_ordered` + 쿠팡 `received_qty`(`received_date` 기준)) ÷ 28. `baseDate`가 `null`이면 0.
- `days_of_cover` = 수요 > 0이면 `stock ÷ 수요`, 아니면 `null`
- `threshold_days` = 리드타임이 있으면 `리드타임 + settings.safety_days`, 없으면 `null`
- `suggested_qty`: 수요 > 0이고 리드타임이 있을 때만 계산한다. 그 밖에는 `null`.
  - `q = ⌈수요 × (리드타임 + settings.target_days) − stock⌉`. 부동소수점 오차로 1개가 더 붙지 않게, 올림 전에 소수 9자리에서 반올림한다(예: 550.0000000001 → 550).
  - `q ≤ 0`이면 `null`. MOQ가 있고 0보다 크면 `max(q, moq)`, 아니면 `q`. MOQ의 배수로 올리지 않는다.
- `status` (위에서부터 처음 맞는 것):
  1. `stock = 0`이고 수요 > 0 → `'stockout'`
  2. 수요 = 0 → `'no_demand'`
  3. `threshold_days`가 있고 `days_of_cover < threshold_days` → `'risk'`
  4. 그 밖 → `'ok'`
- 정렬: `stockout` → `risk`(`days_of_cover` 오름차순) → `ok` → `no_demand`. 같은 그룹 안의 나머지는 `sku` 오름차순.

### `computeOverdue`

- `baseDate`가 `null`이면 `[]`.
- `expected_date < baseDate`이고 `received_qty < confirmed_qty`인 쿠팡 발주 행.
- `shortfall_qty = confirmed_qty − received_qty`, `days_overdue = diffDays(baseDate, expected_date)`, `name`은 상품 마스터에서(없으면 `null`).
- 정렬: `days_overdue` 내림차순, 같으면 `po_id` 오름차순.

### 테스트 (반드시 포함)

- **DATA_SPEC 예시**: 기준일까지 28일 동안 아마존 판매 280개 → 수요 10/일. 재고 `available 300` + `inbound 200` = 500, 리드타임 45, 안전재고 14, 목표 보유일 60.
  - `days_of_cover = 50`, `threshold_days = 59`, `status = 'risk'`
  - MOQ 500 → `suggested_qty = 550`, MOQ 1,000 → `1000`, MOQ `null` → `550`
- 수요 창: 기준일 − 28일의 판매는 빠지고, 기준일 − 27일과 기준일의 판매는 들어간다. 쿠팡 `received_qty`도 `received_date`가 창 안이면 더한다.
- 스냅샷이 여러 날짜면 가장 늦은 날짜만 쓴다. 같은 SKU의 두 행은 더한다.
- 리드타임 없음 → `threshold_days`·`suggested_qty` `null`, 재고가 있으면 `'ok'`
- 수요 0 → `'no_demand'`, `days_of_cover`·`suggested_qty` `null`
- 재고 0, 수요 > 0 → `'stockout'`, `days_of_cover = 0`
- 계산 수량 ≤ 0(재고가 충분) → `suggested_qty null`, MOQ가 있어도 `null`
- 정렬 순서(stockout → risk 빠른 순 → ok → no_demand)
- 미납: 기준일 `2026-11-29`, 예정일 `2026-11-25`, 확정 300·입고 180 → 부족 120, 지연 4일. 예정일이 기준일과 같거나 늦으면 제외, 다 입고됐으면 제외. 지연 긴 순 정렬.

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # reorder 테스트 포함 전체 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가?
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가?
3. 결과에 따라 `phases/1-metrics/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"` (내보낸 함수 이름 포함)
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 오늘 날짜(`Date.now()`, `new Date()`)를 쓰지 마라. 이유: 기준일은 데이터의 마지막 날짜이고, 인자로 받는다.
- 날짜를 `Date` 객체로 직접 계산하지 마라. 이유: 날짜는 `period.ts` 헬퍼로만 계산한다 (AGENTS.md CRITICAL).
- MOQ의 배수로 올리지 마라. 이유: DATA_SPEC은 MOQ를 최소 주문 수량으로만 쓴다.
- `sku.ts`를 고치지 마라. 이유: 이 step은 `reorder.ts`만 다룬다.
- 기존 테스트를 깨뜨리지 마라
