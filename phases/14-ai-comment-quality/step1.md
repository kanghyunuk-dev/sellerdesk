# Step 1: ai-input-v2

AI 입력을 원인 해석이 가능한 모양으로 바꾼다. 값은 모두 화면 표기 글(`lib/format`)이고, 채널별 KPI·최근 추세·순이익 변화가 큰 SKU·결정할 일의 근거 값이 들어간다. 라우트 검증과 카드의 호출도 새 모양에 맞춘다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/ARCHITECTURE.md`의 다음 부분:
  - "타입"의 `AiInput`(새 모양), `WeeklyReport`의 `prev_sku_rows`.
  - "모듈 경계"의 lib/report(`toAiInput(report, trend)`)와 route(400 조건).
  - "데이터 흐름"의 리포트 줄.
- `/docs/DATA_SPEC.md`의 "AI 코멘트 (5순위)" > "AI 입력"과 "증감 글" 전체. 이 step의 기준이다.
- `/src/types/index.ts`의 `AiInput`, `WeeklyReport`, `TrendPoint`, `SkuRow`, `ReorderRow`, `OverdueRow`
- `/src/lib/report/ai.ts`와 `ai.test.ts`: 지금의 `toAiInput(report)`.
- `/src/lib/format.ts`: `formatKrw`, `formatPercent`, `formatUsd`, `formatInt`, `formatDecimal1`, `formatDays`, `formatWeek`.
- `/src/lib/metrics/period.ts`의 `addDays`, `/src/lib/metrics/reorder.ts`의 `compareText`.
- `/src/app/api/report/comment/route.ts`와 `route.test.ts`: 지금의 zod 스키마.
- `/src/components/AiCommentCard.tsx`와 `AiCommentCard.test.tsx`, `/src/app/report/page.tsx`와 `page.test.tsx`

## 작업

### 1. 타입 (`src/types/index.ts`)

`AiInput`을 ARCHITECTURE의 새 모양으로 바꾼다. 값은 모두 `string`이다.
- `kpis`의 `label`은 `'매출' | '아마존 매출' | '쿠팡 매출' | '순이익' | '마진율' | '광고비'`.
- `reorder`의 `status`는 `'품절' | '품절 위험'`.
- 옛 필드(`current`, `previous`, `change`, 숫자형 `days_of_cover` 등)는 남기지 마라.

### 2. `toAiInput(report: WeeklyReport, trend: TrendPoint[]): AiInput` (`lib/report/ai.ts`)

DATA_SPEC "AI 입력"과 "증감 글"을 그대로 따른다. 요점:
- `kpis` 6행 순서 고정. 매출·순이익·광고비의 증감은 `report.change`의 비율, 마진율은 `margin_pp`, 아마존·쿠팡 매출은 `(이번 주 − 전주) ÷ |전주|`(전주 0이나 `null`이면 `—`)로 구한다. 전주가 없으면 `previous`·`change`는 `—`.
- `trend`는 마지막 6주, 오래된 주부터. 주 글은 `formatWeek({ start: week_start, end: addDays(week_start, 6) })`.
- `movers`는 이번 주 `sku_rows`와 전주 `prev_sku_rows`의 SKU를 합쳐 순이익 차이의 절댓값이 큰 순서로 최대 5개. 한쪽에 행이 없으면 그쪽 매출·순이익·광고비는 0, 마진율·ACoS·손익분기 ACoS는 `—`. 행이 있는 쪽의 `profit_krw`가 `null`이거나 차이가 0이면 뺀다. 같으면 `compareText(sku)` 순. `report.previous`가 `null`이면 `[]`.
- `reorder`·`ad_loss`·`overdue`는 각 리포트 순서로 앞 5개.
- 증감 글은 이 파일의 내부 함수로 만든다: 비율 `23.3% 증가`·`0.1% 감소`·`변화 없음`·`—`, %p `0.9%p 상승`·`0.9%p 하락`, 금액 `734,768원 증가`·`441,588원 감소`. 크기는 `formatPercent(|값|)`·`formatKrw(|값|)`로 쓰고, 그 글이 `0.0%`·`0원`이면 `변화 없음`이다.
- 결과에는 정의된 키만 둔다. 상품명(`name`)을 넣지 마라.

테스트를 먼저 쓴다(`ai.test.ts`의 `toAiInput` 테스트를 새 모양으로 바꾼다).
- 샘플 리포트(`computeDashboard(generateSample(), DEFAULT_SETTINGS)`의 `report`, `trend`)에서:
  - `kpis[0]`은 `{ label: '매출', current: '24,825,330원', previous: '20,134,646원', change: '23.3% 증가' }`, 아마존 매출의 `change`는 `0.1% 감소`, 쿠팡 매출은 전주가 `0원`이라 `—`, 마진율은 `0.9%p 상승`.
  - `movers` 첫 행은 `OF-LAM100`이고 `profit_change`는 `734,768원 증가`. `AR-PST48`의 `profit_change`는 `441,588원 감소`.
  - `reorder[0]`은 `OF-LAM20`, `status: '품절 위험'`, `days_of_cover: '9일'`, `lead_time: '40일'`, `suggested_qty: '1,468'`.
  - `trend`는 6개이고 마지막 `week`는 `11/23~11/29`.
  - `JSON.stringify` 결과에 샘플 상품명(예: `코팅 시트`)이 없다.
  - 위 기대값은 지금 샘플로 계산한 값이다. 실제 결과와 다르면 기대값을 고치기 전에 DATA_SPEC 규칙대로 구현했는지 먼저 확인하라.
- 한쪽 주에만 있는 SKU가 `movers`에 0과 `—`로 들어간다. `profit_krw`가 `null`인 SKU와 차이가 0인 SKU는 빠진다. 6개 이상이면 5개만 남는다.
- 전주가 없는 리포트: `previous`·`change`가 `—`, `movers`는 `[]`.
- 증감 글: `0.0004` 비율은 `변화 없음`, 음수 금액은 `감소`, `null`은 `—`.

### 3. 라우트 검증 (`src/app/api/report/comment/route.ts`)

zod `.strict()` 스키마를 새 `AiInput`에 맞춘다(ARCHITECTURE route의 400 조건).
- 값 글은 `string` 최대 30자, `sku`는 1~100자, `status`는 `'품절' | '품절 위험'`.
- `kpis`는 정확히 6행이고 `label`이 위 순서와 같아야 한다.
- `trend`는 최대 6개, `movers`·`reorder`·`ad_loss`·`overdue`는 각 최대 5개.
- 16KB 제한, 환경변수, 로그, `maxDuration`, `summarize`·`cleanComment` 호출은 그대로 둔다.

테스트를 고친다(`route.test.ts`). 요청 본문은 `toAiInput(report, trend)`로 만든다. 400 경우: 정의에 없는 키(안쪽 포함), `kpis` 5행·순서 바뀜, `trend` 7개, `movers` 6개, `sku` 101자, 값 31자, 숫자 값(글이 아님), 잘못된 `status`. 16KB 테스트는 새 모양으로 다시 맞춘다.

### 4. 카드와 페이지

- `AiCommentCard`에 `trend: TrendPoint[]` prop을 더하고 요청 본문을 `toAiInput(report, trend)`로 만든다.
- `src/app/report/page.tsx`는 `model.trend`를 넘긴다.
- 카드 테스트의 요청 본문 기대값을 새 모양으로 바꾼다. 나머지 동작(만드는 중, 실패, 늦은 응답 무시)은 그대로다.

## Acceptance Criteria

```bash
npm run lint    # ESLint 에러 없음
npm run build   # 컴파일 에러 없음
npm run test    # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (새 함수는 `src/lib/report/ai.ts` 안)
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib/**`에서 react·next import 금지, 서버로 상품명을 보내지 않음, 날짜 계산은 `period.ts` 헬퍼)
3. 결과에 따라 `phases/14-ai-comment-quality/index.json`의 step 1을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `src/services/gemini.ts`의 시스템 지시는 고치지 마라. 이유: step 3의 범위다.
- 숫자 확인(`findUnknownNumbers`)과 상품명 붙이기는 만들지 마라. 이유: step 2·3·4의 범위다.
- `toAiInput`에 `name`이나 경고 문장을 넣지 마라. 이유: 서버로는 집계 수치와 SKU 코드만 보낸다(AGENTS.md CRITICAL).
- `new Date('YYYY-MM-DD')`로 날짜를 계산하지 마라. 이유: AGENTS.md CRITICAL. `addDays`를 쓴다.
- `cleanComment`, `DataProvider`, 메신저용 글·엑셀은 고치지 마라.
- 기존 테스트를 지우거나 약하게 만들지 마라(옛 모양을 확인하던 테스트는 새 모양으로 바꾼다).
