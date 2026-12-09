# Step 4: review-fixes

리뷰에서 나온 사소한 문제 두 가지를 고친다. 동작을 넓히지 말고 아래 항목만 고친다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "계산 규칙" 표의 "정산 요약 (6순위)" 행
- `/src/lib/metrics/settlement.ts`와 `/src/lib/metrics/settlement.test.ts`
- `/src/components/SettlementTable.tsx`와 `/src/components/SettlementTable.test.tsx`
- `/src/lib/format.ts` (`formatUsd`, `DASH`)

## 작업

테스트를 먼저 고치거나 더한 뒤 구현을 고친다.

### 1. 정산 합계가 `-0`이 되어 "-$0.00"으로 보이는 문제 (`src/lib/metrics/settlement.ts`)

- 지금 `roundUsd`는 `Math.round(amountUsd * 100) / 100`이다. 합이 `(-0.005, 0)` 사이의 작은 음수이면 결과가 `-0`이 되고, `formatUsd(-0)`은 "-$0.00"을 그린다. 예: 같은 정산에 `sales` 0.3, `referral_fee` -0.1, `refund` -0.2 → 합계가 -2.8e-17 → `total_usd`가 `-0`.
- `roundUsd`가 `-0` 대신 `0`을 돌려주게 고친다. 다섯 금액(`sales_usd`, `fees_usd`, `refund_usd`, `other_usd`, `total_usd`) 모두 이 함수를 거치므로 한 곳만 고친다.
- `settlement.test.ts`에 테스트를 더한다:
  - 위 예(0.3, -0.1, -0.2)의 `total_usd`가 `0`이고 `Object.is(row.total_usd, -0)`이 `false`다.
  - `refund` 한 줄이 -0.004인 정산의 `refund_usd`가 `0`이고 `-0`이 아니다.
- `src/lib/format.ts`의 `formatUsd`는 바꾸지 않는다. 이유: 다른 화면에도 쓰이고, 이번에 고칠 범위는 정산 요약뿐이다.

### 2. `SettlementTable`의 쓰이지 않는 분기 (`src/components/SettlementTable.tsx`)

- `UsdCell`이 `formatUsd` 결과가 `DASH`인지 보고 회색(`text-neutral-400`)을 붙이는데, `SettlementSummaryRow`의 금액은 항상 숫자라 이 분기는 실행되지 않는다. 이 분기를 지워 셀 클래스를 `${cellClass} text-right tabular-nums` 하나로 둔다. 쓰지 않게 된 `DASH` import도 지운다.
- 화면에 보이는 결과는 바뀌지 않는다. 기존 `SettlementTable.test.tsx`가 그대로 통과해야 한다.

## Acceptance Criteria

```bash
npm run lint    # ESLint 에러 없음
npm run build   # 컴파일 에러 없음
npm run test    # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가?
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib/**`에서 react·next import 금지)
3. 결과에 따라 `phases/10-trend-settlement/index.json`의 step 4를 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `formatUsd`나 다른 `format` 함수를 바꾸지 마라. 이유: 다른 화면의 표시가 함께 바뀐다.
- 정산 요약의 정렬, 기간, 금액 분류 규칙을 바꾸지 마라. 이유: DATA_SPEC대로 이미 맞다.
- 추세(`trend.ts`)와 차트는 고치지 마라. 이유: 이번 리뷰에서 문서만 고쳤고 코드는 DATA_SPEC대로 맞다.
- 기존 테스트를 지우거나 약하게 만들지 마라.
