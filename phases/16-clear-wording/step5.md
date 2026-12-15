# Step 5: unknown-amazon-profit

이익을 모르는 SKU가 있는 주에 "아마존 증감"이 틀리게 나오는 문제를 고친다.

지금 `computeKpis`는 아마존 이익이 `null`인 SKU(그 주에 아마존에서 팔렸는데 수수료·원가가 빈 SKU)를 빼고 합한다. 활동이 없는 SKU의 이익은 0이라, 이번 주에 그런 SKU만 팔리면 합계가 0이 되어 결론이 `순이익 −61.9%(아마존 −100.0%)`가 된다. 한 SKU만 비어 있어도 매출 증감에는 들어가고 순이익 증감에서는 빠져 두 값의 기준이 다르다.

## 읽어야 할 파일

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "계산 규칙" > "KPI 합계", "아마존 증감", "리포트 결론", "3줄 요약"
- `/src/lib/metrics/sku.ts`의 `computeSkuRow`·`computeKpis`, `sku.test.ts`
- `/src/lib/metrics/summary.ts`의 `headlineParts`
- `/src/lib/metrics/dashboard.test.ts`

## 작업

테스트를 먼저 고치고 쓴다.

### 1. `computeKpis`의 `amazon_profit_krw`

- SKU별 `amazon_profit_krw`의 합이다. `null`인 SKU가 하나라도 있거나 행이 없으면 `null`이다.
- `profit_krw`, `margin` 등 다른 값의 계산은 바꾸지 않는다.

### 2. 테스트

- `sku.test.ts`: 기대값이 바뀌는 곳은 이익을 모르는 SKU가 섞인 두 경우(`fixtureRows()` 전체와 `MISSING-FEE`가 섞인 경우)의 `amazon_profit_krw`이고 `null`이 된다. 모든 SKU의 이익을 알 때 합계가 나오는 경우가 남아 있는지 확인하고, 없으면 더한다.
- `dashboard.test.ts`에 샘플 데이터의 `OF-LAM100`만 `amazon_fba_fee_usd: null`로 바꾼 경우를 더한다:
  - 이번 주와 전주의 `amazon_profit_krw`가 `null`이다.
  - 결론: `전주 대비 매출 +23.3%, 순이익 +29.5%. 결정할 일 3건(발주 1, 광고 축소 1, 쿠팡 미납 1).`
  - 요약 ①에 `(아마존`이 없고 `쿠팡 매출은 입고된 주에 잡히며 4,708,800원(전주 0원)입니다.`로 끝난다.
- 원래 샘플의 결론과 3줄 요약(`(아마존 −0.1%)`, `(아마존 −7.6%)`)은 그대로여야 한다.

## Acceptance Criteria

```bash
npm run lint    # ESLint 에러 없음
npm run build   # 컴파일 에러 없음
npm run test    # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아래를 확인한다:
   - 샘플의 `amazon_profit_krw`가 이번 주 `6_925_184`, 전주 `7_492_764` 그대로인가?
   - `headlineParts`의 조건은 그대로이고 `computeKpis`만 바뀌었는가?
   - ARCHITECTURE.md 디렉토리 구조와 AGENTS.md CRITICAL 규칙을 어기지 않았는가?
3. 결과에 따라 `phases/16-clear-wording/index.json`의 step 5을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `profit_krw`(전체 순이익)의 합계 규칙을 바꾸지 마라. 이유: 전체 순이익은 빠진 SKU·채널을 경고로 알리고 나머지를 합하는 것이 문서 규칙이다.
- 화면 컴포넌트를 고치지 마라. 이유: `amazonChange`가 `null`이면 이미 괄호와 아마존 줄이 나오지 않는다.
- 문서(`docs/`, `README.md`)를 고치지 마라. 이유: 이 phase의 문서는 이미 이 브랜치에 반영돼 있다. 문서와 코드가 다르면 코드를 문서에 맞춘다.
- 기존 테스트를 지우거나 약하게 만들지 마라. 규칙이 바뀐 기대값만 새 규칙의 값으로 바꾼다.
