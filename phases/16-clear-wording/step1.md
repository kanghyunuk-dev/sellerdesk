# Step 1: reorder-rule

추천 수량과 발주 추천 개수의 뜻을 주간 리포트와 맞춘다. 지금은 재고가 충분한(정상) SKU에도 추천 수량이 나오고, "발주 추천" 옆 개수가 전체 SKU 수다. 둘 다 품절·품절 위험 SKU만 세게 한다.

## 읽어야 할 파일

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "계산 규칙" > "발주 추천", "재고 상태", "경계값"
- `/docs/PRD.md`의 화면 표 `/inventory`
- `/docs/DESIGN.md`의 "용어 툴팁" 표 > 추천 수량
- `/src/lib/metrics/reorder.ts`, `reorder.test.ts`: `computeReorder`, `computeSuggestedQty`, `getReorderStatus`(step 0에서 `stockoutGapDays`를 더했다)
- `/src/lib/metrics/dashboard.ts`, `dashboard.test.ts`: `urgentReorder` 필터
- `/src/app/inventory/page.tsx`, `page.test.tsx`
- `/src/components/ReorderTable.tsx`, `ReorderTable.test.tsx`, `/src/components/TermTooltip.tsx`

## 작업

테스트를 먼저 쓴다.

### 1. 판정 함수 (`src/lib/metrics/reorder.ts`)

```ts
export function isUrgentReorder(status: ReorderStatus): boolean; // 'stockout' 또는 'risk'
```

`computeReorder`(추천 수량 조건), `dashboard.ts`의 `urgentReorder` 필터, 재고·발주 화면의 개수가 이 함수 하나를 같이 쓴다. 이유: 세 곳의 기준이 어긋나면 화면마다 발주 건수가 달라진다.

### 2. 추천 수량

- 상태가 품절·품절 위험일 때만 지금 식(`computeSuggestedQty`)으로 계산하고, 나머지(`ok`, `no_lead_time`, `no_demand`)는 `null`이다. 식 자체와 MOQ 규칙은 바꾸지 않는다.
- 테스트:
  - 샘플(`computeDashboard(generateSample(), DEFAULT_SETTINGS)`): 추천 수량이 있는 행은 `OF-LAM20`(1,468) 하나다. `OF-LAM100`은 `ok`이고 `null`이다.
  - 샘플에서 안전재고 60일: `OF-LAM20` 1,468과 `OF-LAM100` 500(MOQ) 두 행이 `risk`이고 나머지는 `null`이다.
  - 지금의 "계산 수량이 0 이하면 MOQ가 있어도 추천하지 않는다" 테스트는 상태가 `ok`인 경우라 새 규칙에서는 뜻이 없다. `risk`인데 계산 수량이 0 이하인 경우로 바꾼다: 안전재고 60, 목표 보유일 7, 리드타임 45, 28일 판매 28개, 재고 60개, MOQ 500 → `status: 'risk'`, `suggested_qty: null`.
  - 재고가 충분해 `ok`이지만 식으로는 수량이 나오는 경우(리드타임 45, 안전재고 14, 목표 보유일 60, 28일 판매 28개, 재고 70개) → `ok`, `null`.

### 3. 재고·발주 화면 (`src/app/inventory/page.tsx`)

- "발주 추천" 카드의 개수(`count`)를 `isUrgentReorder`인 행 수로 바꾼다. 표에는 지금처럼 모든 SKU가 나온다.
- 테스트(`page.test.tsx`): 샘플에서 "발주 추천" 제목 옆 개수가 1이고 표의 본문 행은 12개다.

### 4. 툴팁 (`src/components/TermTooltip.tsx`)

`TERM_TIPS.suggested_qty`를 `max(일평균 수요 × (리드타임 + 목표 보유일) − 재고, MOQ). 품절·품절 위험일 때만 계산합니다.`로 바꾼다. `ReorderTable.test.tsx` 픽스처에 정상 행인데 추천 수량이 든 것이 있으면 `null`로 맞춘다(표는 값을 그대로 그린다).

## Acceptance Criteria

```bash
npm run lint    # ESLint 에러 없음
npm run build   # 컴파일 에러 없음
npm run test    # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아래를 확인한다:
   - 샘플에서 발주 추천 개수, 추천 수량이 있는 행 수, 주간 리포트의 발주 건수가 모두 1인가?
   - `'stockout' || 'risk'` 비교가 `isUrgentReorder` 말고 새로 늘지 않았는가?
   - ARCHITECTURE.md 디렉토리 구조와 AGENTS.md CRITICAL 규칙을 어기지 않았는가?
3. 결과에 따라 `phases/16-clear-wording/index.json`의 step 1을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 추천 수량 식, 기준 일수, 상태 판정, 표의 정렬을 바꾸지 마라. 이유: 이 step은 수량을 보여 줄 조건만 바꾼다.
- 정상 행을 표에서 빼지 마라. 이유: 재고 상태를 한눈에 보는 표다.
- `lib`에서 react·next를 import하지 마라.
- 문서(`docs/`, `README.md`)를 고치지 마라. 이유: 이 phase의 문서는 이미 이 브랜치에 반영돼 있다. 문서와 코드가 다르면 코드를 문서에 맞춘다.
- 기존 테스트를 지우거나 약하게 만들지 마라. 규칙이 바뀐 기대값만 새 규칙의 값으로 바꾼다.
