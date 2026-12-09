# Step 1: settlement-lib

SKU 성과 화면의 정산 요약 표에 쓸 `model.settlement`를 계산한다. 지금 `computeDashboard`는 `settlement: []`를 돌려준다. 화면은 step 3에서 만든다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "표준 양식"(`amazon_settlement`, 값 타입의 `amount_type`), "계산 규칙" 표의 "정산 요약 (6순위)" 행
- `/docs/ADR.md`의 ADR-008, ADR-013 (정산을 이익 계산에 쓰지 않는 이유)
- `/docs/ARCHITECTURE.md`의 "타입"(`SettlementSummaryRow`) 절
- `/src/types/index.ts` (`SettlementLine`, `SettlementSummaryRow`)
- `/src/lib/metrics/dashboard.ts`와 테스트
- `/src/lib/metrics/reorder.ts` (`compareText`)
- `/src/lib/metrics/period.ts` (`compareDates`)
- `/src/lib/sample/generate.ts` (샘플 정산 데이터)
- 이전 step에서 만든 `/src/lib/metrics/trend.ts`

## 작업

테스트를 먼저 쓴 뒤 구현한다.

### 1. `computeSettlementSummary` (`src/lib/metrics/settlement.ts`)

```ts
export function computeSettlementSummary(lines: readonly SettlementLine[]): SettlementSummaryRow[]
```

DATA_SPEC "정산 요약 (6순위)" 행을 따른다.

- `settlement_id`별로 모은다. 사용자 값이 키이므로 `Map`을 쓴다(AGENTS.md CRITICAL).
- `start`·`end`: 그 정산의 가장 이른·늦은 `posted_date`.
- `sales_usd` = `amount_type`이 `sales`인 `amount_usd` 합, `fees_usd` = `referral_fee` + `fba_fee`, `refund_usd` = `refund`, `other_usd` = `other`, `total_usd` = 넷의 합. 부호는 파일 그대로 더한다(수수료·환불은 보통 음수).
- 달러 합은 센트 단위로 반올림한다(`Math.round(v * 100) / 100`). 이유: 부동소수점 오차(`0.30000000000000004`)를 없애 표시와 테스트가 같은 값을 쓰게 한다. `total_usd`는 반올림한 네 값의 합을 다시 반올림한다.
- 정렬: `end`가 늦은 정산부터, 같으면 `settlement_id`를 `compareText`로.
- `sku`는 쓰지 않는다(정산 단위 요약이다).

### 2. `computeDashboard`에 연결 (`src/lib/metrics/dashboard.ts`)

- `settlement: computeSettlementSummary(ds.amazon_settlement)`. 완성된 주(`report`)와 관계없이 계산한다.
- 이익 계산(`sku_rows`, `report`, `warnings`)은 바꾸지 않는다.

### 3. 테스트

`src/lib/metrics/settlement.test.ts`:
- 두 정산의 줄을 섞어 넣으면 정산별로 판매·수수료·환불·기타·합계와 기간이 맞다(수수료는 `referral_fee`와 `fba_fee`를 더한 값)
- 정렬: 기간 끝이 늦은 정산이 먼저, 끝이 같으면 `settlement_id` 순
- `0.1 + 0.2` 같은 값이 `0.3`으로 나온다
- 한 종류가 없는 정산은 그 값이 0
- 빈 배열 → 빈 배열

`src/lib/metrics/dashboard.test.ts`:
- 샘플의 `model.settlement`가 비어 있지 않고, 모든 행의 `total_usd`가 네 값의 합(센트 반올림)과 같고, 첫 행의 `end`가 가장 늦다
- 정산 파일만 있는 데이터(판매·광고 없음, `report = null`)에서도 `model.settlement`가 나온다
- 샘플에서 정산 파일을 빼도 `report.current`가 그대로다(이익 계산에 쓰지 않음)

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·새 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/lib/metrics/`에 파일 추가)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`Map`, `lib`에 react·next 없음, 날짜 비교는 `period.ts`)
3. 결과에 따라 `phases/10-trend-settlement/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 정산 금액을 이익·KPI·경고 계산에 넣지 마라. 이유: ADR-008·ADR-013. 정산 요약은 참고 표다.
- 달러를 원으로 환산하지 마라. 이유: DATA_SPEC은 달러 그대로 보여 준다.
- `SettlementSummaryRow` 타입이나 `DashboardModel` 모양을 바꾸지 마라. 이유: ARCHITECTURE의 타입 약속이다.
- 화면 코드(`src/app/`, `src/components/`)를 이 step에서 고치지 마라. 이유: step 3의 범위다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 이 브랜치에서 고쳤고, 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
