# Step 2: channel-summary

결론과 3줄 요약이 정확히 읽히게 한다.
- 쿠팡 매출은 입고된 주에만 잡힌다. 샘플은 전체 순이익이 26.4% 늘었지만 아마존 순이익은 7.6% 줄었다. 전체 증감만 보이면 좋은 주로 잘못 읽는다. 그래서 아마존 증감을 함께 쓴다.
- 3줄 요약 ②에 바로 발주해도 생기는 품절 기간을 쓴다.

## 읽어야 할 파일

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "계산 규칙" > "KPI 합계", "품절 예상 일수", "전주 대비", "아마존 증감", "리포트 결론", "3줄 요약". 이 step의 기준이다.
- `/docs/DESIGN.md`의 "KPI 카드"(화살표와 화면 읽기용 글자), "리포트 결론"
- `/docs/ARCHITECTURE.md`의 타입 `Kpis`
- `/src/types/index.ts`
- `/src/lib/metrics/sku.ts`(`computeKpis`, `changeRate`), `sku.test.ts`
- `/src/lib/metrics/summary.ts`, `summary.test.ts`
- `/src/lib/metrics/reorder.ts`의 `stockoutGapDays`(step 0)
- `/src/lib/metrics/dashboard.test.ts`, `/src/lib/report/markdown.ts`, `/src/lib/report/workbook.ts`: `headline`과 `summaryLines`를 그대로 쓴다
- `/src/components/ReportHeadline.tsx`, `ReportHeadline.test.tsx`, `/src/components/KpiCard.tsx`, `/src/lib/format.ts`(`formatChangeRate`, `formatChangeArrow`)

## 작업

테스트를 먼저 쓴다.

### 1. 아마존 순이익 합계

- `Kpis`에 `amazon_profit_krw: number | null`을 더한다(`profit_krw` 다음).
- `computeKpis`: SKU별 `amazon_profit_krw`(`null` 제외)의 합. 모두 `null`이거나 행이 없으면 `null`. `profit_krw`의 규칙과 같은 방식이다.
- 샘플 값: 이번 주 `6_925_184`, 전주 `7_492_764`.
- 화면의 KPI 카드, KPI 표, SKU 합계 행, 엑셀에 새 항목을 더하지 않는다.

### 2. 아마존 증감 (`src/lib/metrics/summary.ts`)

`HeadlineParts`에 필드를 하나 더한다.

```ts
amazonChange: { revenue_krw: number; profit_krw: number } | null;
```

다음을 모두 만족할 때만 값이 있고, 하나라도 아니면 `null`이다.
1. `showChange`가 `true`다.
2. `previous`가 있고, 이번 주나 전주의 `coupang_revenue_krw`가 0보다 크다.
3. `changeRate`로 구한 아마존 매출(`amazon_revenue_krw`)과 아마존 순이익(`amazon_profit_krw`)의 증감률이 둘 다 유한한 수다.

`reportHeadline`, `summaryLines`, `ReportHeadline`이 모두 이 값을 쓴다. 조건을 다른 곳에 다시 쓰지 마라.

### 3. 문장

- `reportHeadline`: `amazonChange`가 있으면 `전주 대비 매출 +23.3%(아마존 −0.1%), 순이익 +26.4%(아마존 −7.6%)`, 없으면 지금 문장 그대로다.
- `summaryLines` ①: 전주 대비 부분에 같은 괄호를 쓴다. 그 뒤에, 전주 데이터가 있고 이번 주나 전주의 쿠팡 매출이 0보다 크면 `쿠팡 매출은 입고된 주에 잡히며 4,708,800원(전주 0원)입니다.`를 붙인다(`formatKrw`). 이 문장은 `amazonChange`가 `null`이어도 쿠팡 매출 조건만 맞으면 붙인다.
- `summaryLines` ②: 가장 급한 SKU 문장 뒤에 `stockoutGapDays`로 한 문장을 붙인다.
  - 0보다 크면 `` `리드타임이 ${formatDays(리드타임)}이라 바로 발주해도 약 ${formatInt(일수)}일간 품절이 예상됩니다.` ``
  - 0이고 상태가 `risk`면 `바로 발주하면 품절 전에 입고할 수 있습니다.`
  - `null`이거나, 0이고 상태가 `stockout`이면 붙이지 않는다.
- 문장 사이는 공백 하나다. ③은 바꾸지 않는다.

샘플의 기대값(글자 그대로 테스트에 쓴다):
- 결론: `전주 대비 매출 +23.3%(아마존 −0.1%), 순이익 +26.4%(아마존 −7.6%). 결정할 일 3건(발주 1, 광고 축소 1, 쿠팡 미납 1).`
- ①: `11/23~11/29 매출 24,825,330원, 순이익 9,471,584원(마진율 38.2%). 전주 대비 매출 +23.3%(아마존 −0.1%), 순이익 +26.4%(아마존 −7.6%). 쿠팡 매출은 입고된 주에 잡히며 4,708,800원(전주 0원)입니다.`
- ②: `품절·품절 위험 SKU는 1개입니다. 가장 급한 SKU는 코팅 시트 20매(소진 예상 9일)입니다. 리드타임이 40일이라 바로 발주해도 약 31일간 품절이 예상됩니다.`

위 값은 샘플을 따로 계산해 확인한 값이다. 다르게 나오면 기대값을 고치기 전에 구현이 규칙과 맞는지 먼저 확인하라.

그 밖의 테스트(`summary.test.ts`):
- 두 주 모두 쿠팡 매출이 0이면 괄호도 쿠팡 문장도 없다(지금 있는 테스트의 문장이 그대로다).
- 이번 주 쿠팡 0원, 전주 쿠팡 매출이 있으면 괄호가 있고 `쿠팡 매출은 입고된 주에 잡히며 0원(전주 …원)입니다.`다.
- 아마존 순이익이 한쪽이라도 `null`이거나 전주 아마존 매출이 0이면 괄호 둘 다 없고 쿠팡 문장은 있다.
- 전주 데이터가 없으면 쿠팡 매출이 있어도 ①은 `전주 데이터 없음.`으로 끝난다.
- ②: 품절(소진 0일)·리드타임 40일 → `… SKU-OUT(품절)입니다. 리드타임이 40일이라 바로 발주해도 약 40일간 품절이 예상됩니다.` / 품절·리드타임 `null`과 품절·리드타임 0일 → `…(품절)입니다.`로 끝남 / 품절 위험·소진 53.57일·리드타임 40일 → `바로 발주하면 품절 전에 입고할 수 있습니다.`로 끝남 / 소진 0.5일·리드타임 40일 → `약 40일간`.
- `dashboard.test.ts`에서 요약 ②와 `Kpis`를 확인하는 기존 기대값을 새 규칙의 값으로 바꾼다.

### 4. 결론 카드 (`src/components/ReportHeadline.tsx`)

- `amazonChange`가 있으면 매출·순이익 큰 숫자 바로 아래에 한 줄씩 둔다: `아마존 ▼ 0.1%`, `아마존 ▼ 7.6%`. `<p className="mt-1 text-xs tabular-nums …">`.
- 색과 화살표는 큰 숫자와 같은 규칙(`formatChangeArrow`, `CHANGE_TONE_CLASSES`)이다. ▲·▼는 `aria-hidden="true"`, 같은 자리에 `sr-only` "증가 "·"감소 ". 반올림해 0.0%면 화살표 없이 보조 색 `아마존 0.0%`.
- `amazonChange`가 `null`이면 이 줄이 없다(카드 높이도 지금과 같다).
- 큰 숫자와 아마존 줄의 화살표 마크업이 같으므로 이 파일 안의 작은 컴포넌트 하나로 같이 쓴다.
- 테스트(`ReportHeadline.test.tsx`): 쿠팡 매출이 있는 리포트에서 두 줄의 글자·색·`aria-hidden`·`sr-only`, 쿠팡 매출이 없으면 `아마존` 글자가 없음, 0.0% 경우.

### 5. 다른 픽스처

`Kpis`를 만드는 테스트 픽스처(`KpiCompareTable`, `SkuTable`, `ai`, `decisions` 등)에 `amazon_profit_krw`를 더한다. 동작 기대값은 그대로 둔다. `markdown.test.ts`·`workbook.test.ts`는 `headline`과 `summaryLines`를 그대로 쓰므로 새 문장이 나오는지 확인한다.

## Acceptance Criteria

```bash
npm run lint    # ESLint 에러 없음
npm run build   # 컴파일 에러 없음
npm run test    # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아래를 확인한다:
   - 샘플의 결론, ①, ②가 위 글자와 똑같은가? 마이너스 기호는 `formatChangeRate`의 `−`(U+2212)인가?
   - 아마존 증감 조건이 `headlineParts` 한 곳에만 있는가?
   - AI 입력(`toAiInput`)의 값이 바뀌지 않았는가?
   - ARCHITECTURE.md 디렉토리 구조와 AGENTS.md CRITICAL 규칙을 어기지 않았는가?
3. 결과에 따라 `phases/16-clear-wording/index.json`의 step 2을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- KPI 카드, KPI 비교 표, SKU 표, 엑셀 열, 추세 차트에 아마존 항목을 더하지 마라. 이유: 결론과 3줄 요약만 바꾸기로 했다.
- AI 입력과 지시문을 바꾸지 마라. 이유: AI 입력에는 이미 채널별 값이 있다.
- 순이익 이름의 "환불 제외"를 고치지 마라. 이유: step 3의 범위다.
- 문서(`docs/`, `README.md`)를 고치지 마라. 이유: 이 phase의 문서는 이미 이 브랜치에 반영돼 있다. 문서와 코드가 다르면 코드를 문서에 맞춘다.
- 기존 테스트를 지우거나 약하게 만들지 마라. 규칙이 바뀐 기대값만 새 규칙의 값으로 바꾼다.
