# Step 1: ai-input-v3

AI 입력을 바꾼다. 추세에 채널별 매출, 순이익 변화 SKU에 채널별 순이익 변화를 넣고, 결정할 일 세 목록(`reorder`·`ad_loss`·`overdue`)을 할 일 `actions` 하나(최대 3개, 확인 필요 순서)로 합친다. 할 일에는 코드가 계산한 품절 전망과 광고 손실액을 넣는다. 라우트 검증도 새 모양에 맞춘다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/ARCHITECTURE.md`의 "타입" `AiInput`, `AiAction`(새 모양)과 "모듈 경계"의 route(400 조건)
- `/docs/DATA_SPEC.md`의 "AI 코멘트 (5순위)" > "AI 입력"과 "증감 글" 전체. 이 step의 기준이다(`actions`, `stockout_outlook`, `ad_loss` 규칙).
- `/src/types/index.ts`의 `AiInput`, `TrendPoint`(step 0에서 `amazon_revenue_krw`·`coupang_revenue_krw`를 더했다), `WeeklyReport`, `SkuRow`, `ReorderRow`, `OverdueRow`
- `/src/lib/report/ai.ts`와 `ai.test.ts`: 지금의 `toAiInput`과 내부 증감 글 함수(`percentChange`, `krwChange`), `moversOf`
- `/src/lib/report/decisions.ts`: 결정할 일 순서(reorder → ad_loss → overdue)
- `/src/lib/format.ts`: `formatKrw`, `formatPercent`, `formatUsd`, `formatInt`, `formatDecimal1`, `formatDays`(내림), `formatShortDate`, `formatWeek`
- `/src/lib/metrics/sku.ts`의 `changeRate`
- `/src/app/api/report/comment/route.ts`와 `route.test.ts`: 지금의 zod 스키마
- `/src/services/gemini.test.ts`, `/src/components/AiCommentCard.test.tsx`: `AiInput`을 쓰는 픽스처

## 작업

### 1. 타입 (`src/types/index.ts`)

ARCHITECTURE의 `AiInput`·`AiAction` 모양으로 바꾼다. 값은 모두 `string`이다.

```ts
export type AiAction =
  | { kind: '발주'; sku: string; status: '품절' | '품절 위험'; available: string; inbound: string; daily_demand: string; days_of_cover: string; lead_time: string; suggested_qty: string; stockout_outlook: string }
  | { kind: '광고 축소'; sku: string; acos: string; break_even_acos: string; ad_spend: string; prev_ad_spend: string; ad_loss: string; revenue_change: string; margin: string }
  | { kind: '쿠팡 미납'; sku: string; expected_date: string; confirmed_qty: string; received_qty: string; shortfall_qty: string; days_overdue: string };
```

- `AiInput.trend`는 `{ week; revenue; amazon_revenue; coupang_revenue; profit }[]`, `movers` 항목에 `amazon_profit_change`, `coupang_profit_change`를 더하고, `reorder`·`ad_loss`·`overdue`를 지우고 `actions: AiAction[]`를 둔다.

### 2. `toAiInput(report, trend)` (`src/lib/report/ai.ts`)

DATA_SPEC "AI 입력"을 그대로 따른다. 요점:
- `trend`: 각 주에 `amazon_revenue`·`coupang_revenue`(`formatKrw`)를 더한다. 키 순서는 `week, revenue, amazon_revenue, coupang_revenue, profit`.
- `movers`: 선정·정렬 규칙은 그대로. `amazon_profit_change`·`coupang_profit_change`는 채널별 순이익의 금액 증감 글(`krwChange`)이다. 한쪽에 행이 없으면 그쪽 값은 0, 행이 있는데 값이 `null`이면 `—`.
- `actions`: `report.reorder`, `report.ad_loss`, `report.overdue`를 이 순서로 이어 붙여 앞 3개(`MAX_AI_ACTIONS = 3`).
  - 발주: `stockout_outlook`은 `days_of_cover`나 `lead_time_days`가 `null`이면 `—`. 아니면 `cover = Math.floor(days_of_cover)`, `cover < lead_time_days`이면 `` `오늘 발주해도 약 ${formatInt(lead_time_days - cover)}일 품절` ``, 아니면 `오늘 발주하면 품절 전 입고`. 발주 기준 일수(`threshold`)와 최소 발주량(`moq`)은 넣지 않는다.
  - 광고 축소: `prev_ad_spend`는 `prev_sku_rows`의 같은 SKU 행 `formatUsd(ad_spend_usd)`(없으면 `formatUsd(0)` = `$0.00`). `revenue_change`는 `movers`와 같은 비율 증감 글(전주 행이 없으면 전주 매출 0 → `—`). `ad_loss`는 `acos`가 `null`이면 `formatKrw(ad_spend_krw)`, `break_even_acos`가 `null`이면 `—`, 아니면 `formatKrw(ad_spend_krw * (1 - break_even_acos / acos))`. 환율을 다시 곱하지 마라.
  - 쿠팡 미납: `expected_date`는 `formatShortDate(expected_date)`.
  - 각 항목에는 위 타입에 적힌 키만 둔다(`kind`가 첫 키).
- 상품명(`name`)을 넣지 마라.

테스트를 먼저 쓴다(`ai.test.ts`의 `toAiInput` 테스트를 새 모양으로 바꾼다).
- 샘플 리포트(`computeDashboard(generateSample(), DEFAULT_SETTINGS)`의 `report`, `trend`)에서:
  - `trend[5]`는 `{ week: '11/23~11/29', revenue: '24,825,330원', amazon_revenue: '20,116,530원', coupang_revenue: '4,708,800원', profit: '9,471,584원' }`, `trend[4].coupang_revenue`는 `0원`.
  - `movers`의 `OF-LAM100`은 `amazon_profit_change: '5,768원 증가'`, `coupang_profit_change: '729,000원 증가'`. `AR-PST48`은 `amazon_profit_change: '441,588원 감소'`, `coupang_profit_change: '변화 없음'`.
  - `actions`는 정확히 다음과 같다(`toEqual`):
    - `{ kind: '발주', sku: 'OF-LAM20', status: '품절 위험', available: '120', inbound: '30', daily_demand: '16.2', days_of_cover: '9일', lead_time: '40일', suggested_qty: '1,468', stockout_outlook: '오늘 발주해도 약 31일 품절' }`
    - `{ kind: '광고 축소', sku: 'AR-PST48', acos: '65.0%', break_even_acos: '41.5%', ad_spend: '$467.84', prev_ad_spend: '$152.42', ad_loss: '236,462원', revenue_change: '변화 없음', margin: '18.9%' }`
    - `{ kind: '쿠팡 미납', sku: 'PE-GRIP', expected_date: '11/25', confirmed_qty: '60', received_qty: '24', shortfall_qty: '36', days_overdue: '4일' }`
  - `JSON.stringify` 결과에 샘플 상품명(예: `코팅 시트`)이 없다.
  - 위 기대값은 지금 샘플로 계산한 값이다. 실제 결과와 다르면 기대값을 고치기 전에 DATA_SPEC 규칙대로 구현했는지 먼저 확인하라.
- 직접 만든 리포트로:
  - 발주 2개 + 광고 손실 2개 + 미납 1개 → `actions`는 발주 2개, 광고 손실 1개(첫 번째) 순서로 3개.
  - 품절 전망: `days_of_cover` 50·리드타임 40 → `오늘 발주하면 품절 전 입고`, `days_of_cover` 0·리드타임 36 → `오늘 발주해도 약 36일 품절`, `days_of_cover` 9.9·리드타임 40 → `오늘 발주해도 약 31일 품절`, `lead_time_days` `null` → `—`.
  - 광고 손실: `acos` `null`이면 광고비 전액, `break_even_acos` `null`이면 `—`. 전주 행이 없으면 `prev_ad_spend: '$0.00'`, `revenue_change: '—'`.
  - 채널 순이익이 `null`인 쪽이 있으면 그 채널의 증감 글은 `—`.
  - 결정할 일이 없으면 `actions`는 `[]`.

### 3. 라우트 검증 (`src/app/api/report/comment/route.ts`)

zod `.strict()` 스키마를 새 `AiInput`에 맞춘다.
- `trend` 항목의 새 키, `movers` 항목의 새 키.
- `actions`: `kind`로 나뉘는 세 모양(`z.discriminatedUnion('kind', …)`, 각 `.strict()`), 최대 3개. 발주의 `status`는 `'품절' | '품절 위험'`.
- 값 글은 지금처럼 최대 30자(`valueText`). 값 모양 정규식은 step 3에서 더한다.
- 16KB 제한, 환경변수, 로그, `maxDuration`, `summarize`·`cleanComment`·`findUnknownNumbers` 호출은 그대로 둔다.

테스트를 고친다(`route.test.ts`). 요청 본문은 `toAiInput(report, trend)`로 만든다. 400 경우를 더한다: `actions` 4개, 정의에 없는 `kind`, 발주 항목에 광고 키(`ad_loss`)가 섞임, 옛 키(`reorder`)가 있음. 16KB 테스트는 새 모양으로 다시 맞춘다.

### 4. 다른 픽스처

`gemini.test.ts`, `AiCommentCard.test.tsx` 등 `AiInput`을 쓰는 테스트 픽스처를 새 모양으로 바꾼다. 동작 기대값은 그대로 둔다.

## Acceptance Criteria

```bash
npm run lint    # ESLint 에러 없음
npm run build   # 컴파일 에러 없음
npm run test    # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (새 내부 함수는 `src/lib/report/ai.ts` 안)
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib/**`에서 react·next import 금지, 서버로 상품명을 보내지 않음, KRW 환산은 `toKrw`로만이므로 여기서 환율을 곱하지 않음, 날짜를 `new Date`로 계산하지 않음)
3. 결과에 따라 `phases/15-ai-comment-accuracy/index.json`의 step 1을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `src/services/gemini.ts`의 시스템 지시는 고치지 마라. 이유: step 3의 범위다.
- `cleanComment`, 할 일 줄 확인·머리 붙이기는 만들지 마라. 이유: step 2의 범위다.
- 값 모양 정규식을 넣지 마라. 이유: step 3의 범위다.
- `toAiInput`에 `name`이나 경고 문장을 넣지 마라. 이유: 서버로는 집계 수치와 SKU 코드만 보낸다(AGENTS.md CRITICAL).
- `decisionItems`, 화면, 메신저용 글, 엑셀은 고치지 마라.
- 기존 테스트를 지우거나 약하게 만들지 마라(옛 모양을 확인하던 테스트는 새 모양으로 바꾼다).
