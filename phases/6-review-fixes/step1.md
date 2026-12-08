# Step 1: dashboard-warnings

경고(`warnings`)의 범위와 문구를 문서에 맞춘다. 문서(`docs/DATA_SPEC.md`의 "경고"와 "쿠팡 매출·이익" 행)는 이 브랜치에서 이미 고쳤다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "쿠팡 매출·이익", "재고 상태", "경고 (`warnings`)" 행
- `/src/lib/metrics/dashboard.ts`(`computeDashboard`, `buildWarnings`, `buildActions`), `/src/lib/metrics/dashboard.test.ts`
- `/src/lib/metrics/sku.ts`(`findMissingCostFields`, `collectWeeklySkus`, `computeCoupang`), `/src/lib/metrics/sku.test.ts`
- `/src/lib/metrics/reorder.ts`(`computeReorder`, `computeOverdue`, `findSkusMissingFromInventory`)
- `/src/lib/format.ts`(`formatInt`), `/src/lib/metrics/reorder.ts`의 `compareText`(SKU 문자열 순 비교. 필요하면 export해서 같이 쓴다)

## 작업

테스트를 먼저 쓰고, 실패를 확인한 뒤 구현을 고친다. `DashboardModel.warnings: string[]`의 모양은 그대로다. 문장 순서는 ①, ②, ③, ④다.

### ① 상품 마스터에 없는 SKU: 범위를 넓힌다

지금은 직전 완성 주 SKU 표(`report.sku_rows`)만 보므로, 재고·쿠팡 발주에만 있는 미등록 SKU는 경고 없이 지나간다.

- 아래 셋 중 하나에라도 `name === null`로 있는 SKU를 모은다: 직전 완성 주 SKU 표, `computeReorder` 결과(재고 파일의 가장 최근 `snapshot_date`), `computeOverdue` 결과(쿠팡 미납).
- 문장은 지금과 같다: `상품 마스터에 없는 SKU: A, B`. 순서는 SKU 표에 나온 순서(지금과 같음) 다음에, 재고·쿠팡 미납에만 있는 SKU를 SKU 문자열 순으로 붙인다. 같은 SKU는 한 번만 쓴다.
- 완성된 주가 없어도(`report === null`) 재고·쿠팡 미납 쪽은 경고한다.
- 상품 마스터가 비어 있으면 지금처럼 ①·②·④ 대신 `마진 계산에는 상품 마스터가 필요합니다` 하나다(③은 지금처럼 따로 붙는다).

### ② 쿠팡 공급가는 따로, 빠진 수량과 함께 알린다

지금은 공급가가 빈 SKU도 `<sku>: … 쿠팡 공급가 값이 비어 있어 순이익을 계산하지 않았습니다`라고만 나와서 쿠팡 매출 합계에서 빠진 것을 알 수 없다.

- 공장 단가, 수수료율·FBA 수수료가 빈 경우의 문장은 그대로다: `<sku>: 공장 단가, 수수료율·FBA 수수료 값이 비어 있어 순이익을 계산하지 않았습니다`.
- 쿠팡 공급가는 그 문장에서 빼고 따로 쓴다: `<sku>: 쿠팡 공급가가 비어 있어 쿠팡 입고 1,200개를 매출과 순이익에 넣지 않았습니다`. 수량은 직전 완성 주의 그 SKU `received_qty` 합이고 `formatInt`로 쓴다.
- 한 SKU에 둘 다 있으면 다른 값 문장 다음에 쿠팡 공급가 문장이다. SKU 사이의 순서는 지금과 같다.
- ②는 완성된 주가 있을 때만 낸다(지금과 같음).
- 필요하면 `findMissingCostFields`의 반환값에 쿠팡 입고 수량을 더한다. 내부 함수이므로 모양은 테스트에 맞춰 정한다.
- 계산(`computeCoupang`, 매출 합계)은 바꾸지 않는다. 공급가가 비면 쿠팡 매출·이익이 `null`이고 매출 합계에서 빠지는 지금 동작이 문서와 같다.

### ③ 재고 파일에 없는 판매 SKU

바꾸지 않는다.

### ④ 리드타임이 빈 SKU (새 경고)

리드타임이 비면 기준 일수가 없어 품절 위험을 판정하지 못하고 `ok`로 나온다.

- `computeReorder` 결과 중 상품 마스터에 있고(`name !== null`), 일평균 수요가 0보다 크고, `lead_time_days === null`인 SKU를 모은다.
- 문장: `리드타임이 비어 있어 품절 위험과 발주 수량을 계산하지 않은 SKU: A, B`(SKU는 `computeReorder` 결과 순서). 없으면 문장을 만들지 않는다.
- 완성된 주가 없어도 낸다.

### 테스트 (`dashboard.test.ts`)

- ①: 재고에만 있는 미등록 SKU, 쿠팡 미납에만 있는 미등록 SKU가 SKU 표의 미등록 SKU 뒤에 붙고, 겹치는 SKU는 한 번만 나온다.
- ②: 공장 단가와 쿠팡 공급가가 모두 빈 SKU가 두 문장으로 나오고, 쿠팡 문장에 그 주 입고 수량이 천 단위 쉼표로 나온다.
- ④: 리드타임이 빈 SKU(수요 있음)는 경고, 수요가 0이면 경고하지 않음, 상품 마스터에 없는 SKU는 ④가 아니라 ①에만 나온다.
- 완성된 주가 없는데(`report === null`) 품절 또는 쿠팡 미납이 있는 데이터: `model.report`는 `null`이고 `model.actions`는 비어 있지 않으며, ①·④ 경고는 나온다.
- 기존 기대값 중 바꿀 수 있는 것은 두 가지뿐이다.
  - `… 쿠팡 공급가 값이 비어 있어 순이익을 계산하지 않았습니다`를 새 ② 두 문장으로 바꾼다.
  - 기존 fixture에서 새 ①(범위 확대)·④ 문장이 생겨 `toEqual`이 달라지면 그 문장을 기대값에 더한다. 기존 문장은 지우지 않는다.

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·추가 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - 경고 계산은 `src/lib/metrics`의 순수 함수에만 있는가? (화면은 `model.warnings`를 그리기만 한다)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib`에서 react·next import 없음, SKU 키 집계는 `Map`/`Set`)
3. 결과에 따라 `phases/6-review-fixes/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `npm run dev`(`next dev`)를 실행하지 마라. 이유: 같은 폴더에서 이미 개발 서버가 돌고 있다.
- 매출·이익 계산, `ActionItem`, 확인 필요 순서, `DashboardModel`·`WeeklyReport` 타입을 바꾸지 마라. 이유: 이번 수정은 경고 문장뿐이다.
- 엑셀(`src/lib/report/`)과 컴포넌트·페이지를 고치지 마라. 이유: 다음 step에서 한다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 고쳤고 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라. 바꿀 수 있는 기대값은 위 "테스트"에 적은 것뿐이다.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지). 이유: 이 브랜치는 push된다.
