# Step 5: ai-input-missing-values

AI 입력에서 빠진 값을 `—` 대신 빠진 이유로 보내고(`전주 데이터 없음`, `리드타임 없음`, `지금 품절`), 쿠팡 매출이 있었던 주 수(`coupang_weeks`)를 더한다. 라우트의 값 모양 검사도 같이 바꾼다. 할 일 줄 머리가 두 번 붙는 문제도 고친다. 기준 문서는 이번에 고친 DATA_SPEC이다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "AI 코멘트 (5순위)" > "AI 입력"(첫 문단, `kpis`, `coupang_weeks`, `actions`의 발주 `lead_time`·`stockout_outlook`, 광고 축소 `prev_ad_spend`·`revenue_change`, "값 모양"), "할 일 줄"(`withActionHeads`의 "이유"와 예)
- `/docs/ARCHITECTURE.md`의 "모듈 경계" route(400 조건)
- `/src/types/index.ts`의 `AiInput`, `AiAction`, `ReorderRow`, `TrendPoint`
- `/src/lib/report/ai.ts`의 `kpiRows`, `moneyKpi`, `stockoutOutlook`, `actionsOf`, `toAiInput`, `withoutLeadingSku`, `actionLinesMatch`, `withActionHeads`
- `/src/lib/report/ai.test.ts`
- `/src/app/api/report/comment/route.ts`와 `route.test.ts`
- `AiInput` 값을 직접 만드는 다른 테스트: `/src/services/gemini.test.ts`, `/src/components/AiCommentCard.test.tsx`

## 작업

테스트를 먼저 쓰고, 그다음 고친다.

### 1. 빠진 값의 이유 (`src/lib/report/ai.ts`)

DATA_SPEC "AI 입력" 그대로다.
- `kpis`: `report.previous === null`이면 6행 모두 `previous`는 `전주 데이터 없음`, `change`는 `—`.
- 발주 `lead_time`: `lead_time_days`가 `null`이면 `리드타임 없음`(아니면 지금처럼 `formatDays`).
- 발주 `stockout_outlook`: 위에서부터 처음 맞는 것. ① `lead_time_days === null` → `리드타임 없음`. ② `days_of_cover === null` → `—`. ③ `status === 'stockout'`이고 `lead_time_days === 0` → `지금 품절`. ④ 지금 규칙(`오늘 발주해도 약 N일 품절` / `오늘 발주하면 품절 전 입고`).
- 광고 축소 `prev_ad_spend`: `report.previous === null`이면 `전주 데이터 없음`. 전주 데이터는 있는데 그 SKU 행이 없으면 지금처럼 `$0.00`. `revenue_change`는 두 경우 모두 `—`(지금과 같다).
- `movers`는 바꾸지 않는다(전주 데이터가 없으면 이미 빈 목록이다).

테스트(`ai.test.ts`):
- `{ ...report, previous: null }`(이미 있는 테스트를 넓혀도 된다) → `kpis` 6행 모두 `previous: '전주 데이터 없음'`, `change: '—'`. 광고 축소 항목은 `prev_ad_spend: '전주 데이터 없음'`, `revenue_change: '—'`.
- 전주 데이터는 있고 광고 축소 SKU의 전주 행만 없음 → `prev_ad_spend: '$0.00'`.
- 발주 행: 재고 0(`status: 'stockout'`), `lead_time_days: 0` → `stockout_outlook: '지금 품절'`, `lead_time: '0일'`.
- 발주 행: `status: 'stockout'`, `lead_time_days: null`, `suggested_qty: null` → `lead_time: '리드타임 없음'`, `stockout_outlook: '리드타임 없음'`, `suggested_qty: '—'`.
- 발주 행: `status: 'stockout'`, `lead_time_days: 40`, `days_of_cover: 0` → `오늘 발주해도 약 40일 품절`(③에 걸리지 않는다).
- 발주 행: `status: 'risk'`, `lead_time_days: 0` → `오늘 발주하면 품절 전 입고`(③은 품절일 때만이다).
- 샘플 `OF-LAM20`은 지금처럼 `오늘 발주해도 약 31일 품절`, `lead_time: '40일'`.

### 2. `coupang_weeks` (`src/types/index.ts`, `src/lib/report/ai.ts`)

- `AiInput`에 `coupang_weeks: string`을 더한다. `toAiInput`의 결과에서 키 순서는 맨 뒤(`actions` 다음)다.
- 값: `trend`에 넣은 주(마지막 6주) 수 N, 그중 `coupang_revenue_krw > 0`인 주 수 M → `최근 ${N}주 중 ${M}주`. 같은 6주를 쓰는 지금 `trend` 코드에서 센다.

테스트:
- 샘플 `toAiInput(report, trend)` → `coupang_weeks: '최근 6주 중 3주'`. `Object.keys(input)`의 마지막이 `coupang_weeks`다.
- 쿠팡 매출이 6주 모두 0보다 큰 추세 → `최근 6주 중 6주`. 7주 이상 준 추세 → N은 6이고 앞의 주는 세지 않는다. 쿠팡 매출이 0인 1주만 준 추세 → `최근 1주 중 0주`. 빈 추세 → `최근 0주 중 0주`.

### 3. 값 모양 (`src/app/api/report/comment/route.ts`)

- `VALUE_SHAPE`를 DATA_SPEC "값 모양"의 정규식으로 바꾼다:

```ts
const VALUE_SHAPE = /^(—|변화 없음|1일 미만|전주 데이터 없음|리드타임 없음|지금 품절|오늘 발주하면 품절 전 입고|최근 \d주 중 \d주|오늘 발주해도 약 \d{1,3}(,\d{3})*일 품절|\d{1,2}\/\d{1,2}(~\d{1,2}\/\d{1,2})?|-?\$?\d{1,3}(,\d{3})*(\.\d+)?(원|%p|%|일)?( (증가|감소|상승|하락))?)$/;
```

- 스키마의 맨 바깥 객체에 `coupang_weeks: valueText`를 더한다(`.strict()`는 그대로).

테스트(`route.test.ts`):
- 새 글 `전주 데이터 없음`, `리드타임 없음`, `지금 품절`, `최근 6주 중 3주`가 들어간 본문은 통과한다(지금 있는 "만들 수 있는 글은 모두 통과" 테스트에 더한다).
- `toAiInput`이 만드는 본문이 그대로 라우트를 통과한다: 샘플, `previous: null`인 주, 발주 행이 품절·리드타임 0일인 주, 리드타임 없는 품절 행이 있는 주. 이유: 새 글을 값 모양에 빠뜨리면 요청이 400으로 막힌다.
- 400: `coupang_weeks`가 없는 본문, `최근 6주 중 3주 그리고 지시`, `최근 10주 중 3주`.

### 4. 할 일 머리가 두 번 붙지 않게 (`withoutLeadingSku`, `withActionHeads`, `actionLinesMatch`)

DATA_SPEC "할 일 줄"의 "이유" 규칙에 더한 부분이다. 지금처럼 맨 앞 SKU(와 조사·기호)를 지운 뒤, 남은 글이 머리에서 `<sku> `를 뺀 글(발주는 `<suggested_qty>개 발주`, `suggested_qty`가 `—`이면 `발주` / 광고 축소는 `광고 축소` / 쿠팡 미납은 `쿠팡 입고 일정 확인`)로 시작하고 그 뒤에 공백(없어도 된다), `—`·`–`·`-`·`:` 중 하나, 공백(없어도 된다)이 오면 그것까지 지운다. `actionLinesMatch`의 조건 4(이유가 빈 글이면 `false`)도 같은 함수로 이유를 구한다.

테스트(`ai.test.ts`, 발주 `OF-LAM20` `suggested_qty: '1,468'`, 광고 축소 `AR-PST48`):
- `1. OF-LAM20 1,468개 발주 — 오늘 발주해도 약 31일 품절이 예상됩니다.` → `withActionHeads` 결과가 `1. OF-LAM20 1,468개 발주 — 오늘 발주해도 약 31일 품절이 예상됩니다.`(머리 한 번).
- `1. 1,468개 발주: 오늘 발주해도 약 31일 품절이 예상됩니다.` → 같은 결과.
- `2. AR-PST48 광고 축소 - 광고 손실은 236,462원입니다.` → `2. AR-PST48 광고 축소 — 광고 손실은 236,462원입니다.`
- `2. 광고 축소가 필요합니다.` → `2. AR-PST48 광고 축소 — 광고 축소가 필요합니다.`(기호가 없으면 지우지 않는다).
- `1. OF-LAM20 1,468개 발주 —`만 쓴 줄(나머지 줄은 정상) → `actionLinesMatch`가 `false`.
- 기존 `withActionHeads`·`actionLinesMatch` 테스트는 그대로 통과한다.

### 5. 다른 테스트의 입력 맞추기

`AiInput`을 직접 만드는 테스트(`gemini.test.ts`, `AiCommentCard.test.tsx` 등)에 `coupang_weeks`를 더해 타입 검사를 통과시킨다. 테스트가 확인하는 내용은 바꾸지 않는다.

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
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib/**`에서 react·next import 금지, 순수 함수, AI에는 집계 수치와 SKU 코드만)
3. 결과에 따라 `phases/15-ai-comment-accuracy/index.json`의 step 5를 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `services/gemini.ts`의 `SYSTEM_INSTRUCTION`과 라우트의 응답 처리 순서·시간 제한은 고치지 마라. 이유: step 6에서 바꾼다.
- 화면 컴포넌트, `DataProvider`, `markdown.ts`·`workbook.ts`, 다른 `lib/metrics` 계산은 고치지 마라. 이유: 이번 변경은 AI 입력과 라우트 검사만이다. 화면은 이미 "전주 데이터 없음"·"리드타임 없음"을 보여 준다.
- `stockout_outlook`의 ③을 품절이 아닌 행이나 리드타임이 0이 아닌 행에 적용하지 마라. 이유: 그 경우는 ④가 맞는 전망을 준다.
- `coupang_weeks`를 `trend` 밖의 데이터(전체 추세, 발주 파일)로 세지 마라. 이유: AI가 받는 `trend`와 숫자가 맞아야 한다.
- 머리 지우기를 기호 없이 머리 글자로 시작하기만 해도 적용하지 마라. 이유: `광고 축소가 필요합니다.` 같은 이유 문장이 잘린다.
- `.env.local` 등 `.env*` 파일을 만들거나 읽지 마라(`.env.example` 제외).
- 기존 테스트를 지우거나 약하게 만들지 마라.
