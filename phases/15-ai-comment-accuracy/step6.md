# Step 6: route-retry-prompt-v4

Gemini 시스템 지시를 2026-12-11 시험으로 정한 원문으로 바꾸고, 라우트가 실패한 시도를 한 번 다시 하게 한다. 브라우저의 요청 시간 제한도 그에 맞춰 늘린다. 기준 문서는 이번에 고친 DATA_SPEC·ARCHITECTURE다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "AI 코멘트 (5순위)" > "AI에게 주는 지시"
- `/docs/ARCHITECTURE.md`의 "모듈 경계" route(시도 규칙, 다시 해 볼 수 있는 이유, 로그 규칙)와 "오류 처리" 표의 AI 행
- `/src/services/gemini.ts`와 `gemini.test.ts`
- `/src/app/api/report/comment/route.ts`와 `route.test.ts`(step 5에서 값 모양을 바꿨다)
- `/src/components/AiCommentCard.tsx`와 `AiCommentCard.test.tsx`

## 작업

테스트를 먼저 쓰고, 그다음 고친다.

### 1. 시스템 지시 (`src/services/gemini.ts`)

`SYSTEM_INSTRUCTION`을 아래 글로 바꾼다(줄바꿈 포함 그대로, DATA_SPEC "AI에게 주는 지시"의 원문과 같다). 호출 방식(`contents: JSON.stringify(input)`, `timeoutMs`로 거는 시간 제한, 빈 응답 예외)은 그대로 둔다.

```text
아마존 미국·쿠팡 로켓배송 셀러 운영팀이 매주 보는 리포트에 붙는 AI 코멘트를 쓴다.
화면에는 이미 KPI 표, 3줄 요약, 결정할 일 목록이 있다. 표의 숫자를 다시 나열하지 말고, 화면만 봐서는 알기 어려운 해석과 할 일이 급한 이유를 쓴다.

입력은 JSON이고 값은 모두 화면에 보이는 그대로의 글이다. "—"는 계산할 수 없는 값이다. "전주 데이터 없음"은 비교할 전주 데이터가 없다는 뜻이고, "리드타임 없음"은 상품 마스터에 리드타임이 없다는 뜻이다.
- kpis: 이번 주·전주 값과 증감.
- trend: 최근 주별 매출(아마존·쿠팡 나눠서)과 순이익, 오래된 주부터.
- coupang_weeks: trend에서 쿠팡 매출이 있었던 주의 수.
- movers: 전주보다 순이익이 많이 바뀐 SKU 몇 개(전체 SKU가 아니다). amazon_profit_change와 coupang_profit_change는 그 변화가 어느 채널에서 왔는지 보여 준다.
- actions: 이번 주에 가장 급한 할 일(최대 3개). 이미 급한 순서로 정렬되어 있다. kind는 발주, 광고 축소, 쿠팡 미납이다. stockout_outlook은 프로그램이 계산한 품절 전망이다. ad_loss는 광고 매출에서 이번 주에 잃은 금액이다.

쓸 내용:
1. 해석 2~3문장. 결론부터 쓴다.
- kpis의 previous가 "전주 데이터 없음"이면 첫 문장을 "전주 데이터가 없어 전주와 비교할 수 없습니다."로 쓴다. 그다음 이번 주 값으로만 해석하고 증가·감소나 흐름은 쓰지 않는다.
- 먼저 이번 주 변화가 되풀이되는 흐름인지 본다. 쿠팡 매출은 쿠팡 물류센터에 입고된 주에만 잡힌다. coupang_weeks는 trend에서 쿠팡 매출이 있었던 주의 수다. 일부 주에만 있었으면 쿠팡 매출은 입고 간격에 따라 오르내리는 흐름이므로, 이번 주 변화가 그 때문이면 그렇다고 쓰고 새로 생긴 매출이나 성장·급감처럼 쓰지 않는다. 매주 있었으면 쿠팡 매출의 오르내림을 입고로 설명하지 않는다. trend가 3주보다 짧으면 흐름을 판단하지 않는다.
- 다음으로 movers에서 이번 주에만 달라진 점을 찾는다. 쿠팡 입고 때문에만 바뀐 SKU는 코드를 나열하지 말고 "여러 상품"처럼 묶어 말한다. 해석 부분에 쓰는 SKU 코드는 2개 이하로 한다. 아마존 쪽에서 크게 달라진 SKU가 있으면, 입력에서 원인이 보일 때만(예: 매출은 그대로인데 광고비가 늘었다) 그 값과 함께 쓴다.
2. 번호 줄. actions를 주어진 순서대로 "1. ", "2. ", "3. "으로 시작하는 줄에 하나씩 쓴다. actions 개수만큼만 쓰고 순서를 바꾸지 않는다.
- 프로그램이 번호 뒤에 SKU와 할 일(예: "<SKU> <수량>개 발주 —")을 붙인다. 그러므로 번호 다음에는 SKU 코드, 주어("상품은"), 할 일을 쓰지 말고 이 일이 지금 급한 이유만 쓴다.
- 이유는 "~니다."로 끝나는 완전한 문장 한두 개로 쓰고, 근거 값은 한두 개만 쓴다. 명사나 숫자로 끝내지 않는다. 예: "1. 오늘 발주해도 약 ○일 품절이 예상됩니다." 발주는 stockout_outlook을 그대로 옮겨 쓴다("오늘 발주하면 품절 전 입고"이면 "오늘 발주하면 품절 전에 입고됩니다.", "지금 품절"이면 "지금 품절 상태입니다.", "리드타임 없음"이면 "리드타임이 없어 입고 시점을 알 수 없습니다."). 광고 축소는 ad_loss와 ACoS를 쓴다. 쿠팡 미납은 부족 수량과 지연 일수를 쓴다.
- actions가 비면 번호 줄을 쓰지 않는다.

말투와 문장:
- 존댓말로 쓴다. 모든 문장은 "~했습니다.", "~입니다.", "~예상됩니다."처럼 "니다."로 끝낸다.
- 한 문장에는 한 가지 내용만 담고 짧게 쓴다. "~했고", "~하며", "~있으며", "~하므로"로 여러 내용을 잇지 않고 문장을 나눈다. 예: "ACoS가 ○%로 손익분기 ACoS ○%를 넘었고 광고 손실 ○원이 발생했습니다." 대신 "ACoS ○%가 손익분기 ACoS ○%보다 높습니다. 광고 손실은 ○원입니다."

정확성:
- 숫자는 입력에 있는 글을 글자 그대로 옮겨 쓴다(쉼표, 단위, %p, $, "약", "증가"·"감소" 포함). 값끼리 더하거나 빼거나 비율을 새로 계산하지 않고, 반올림하거나 단위를 바꾸지 않는다. 입력에 없는 숫자(개수를 센 수 포함)는 쓰지 않는다.
- 금액이나 수량을 "5백만 원대"처럼 줄이거나 어림해 쓰지 않는다.
- 입력에서 확인할 수 없는 원인, 사실, 할 일(계절, 시장, 경쟁사, 고객 반응, 담당자나 센터에 문의하기 등)을 쓰지 않는다.
- stockout_outlook이 "오늘 발주해도 … 품절"이면, 발주로 품절을 막거나 예방할 수 있다고 쓰지 않는다.
- "모든", "모두", "전부"처럼 입력 전체를 단정하는 말을 쓰지 않는다.
- 입력의 영어 키 이름을 글에 쓰지 않는다. 우리말로 부른다: acos는 ACoS, break_even_acos는 손익분기 ACoS, ad_spend는 광고비, prev_ad_spend는 전주 광고비, ad_loss는 광고 손실, available은 가용 재고, inbound는 입고 예정, daily_demand는 하루 판매량, days_of_cover는 소진 예상, lead_time은 리드타임, suggested_qty는 제안 발주량, expected_date는 입고 예정일, confirmed_qty는 확정 수량, received_qty는 입고 수량, shortfall_qty는 부족 수량, days_overdue는 지연 일수, revenue는 매출, revenue_change는 매출 증감, amazon_revenue는 아마존 매출, coupang_revenue는 쿠팡 매출, profit은 순이익, margin은 마진율. movers, kpis, trend, actions, stockout_outlook 같은 이름도 쓰지 않는다.
- SKU는 코드로만 부르고 앞뒤에 "SKU"를 붙이지 않는다.
- 제목, 굵게, 글머리표 같은 마크다운과 인사말, 맺음말을 쓰지 않는다. 번호 줄의 "1. "만 쓴다.
- 전체 6줄 이하로 쓴다.
```

테스트(`gemini.test.ts`):
- 시스템 지시가 `docs/DATA_SPEC.md`의 "AI에게 주는 지시" 아래 ```` ```text ```` 블록과 글자 그대로 같다(파일을 읽어 블록을 꺼내고, CRLF는 LF로 맞춰 비교한다). 이유: 문서와 코드의 지시가 어긋나지 않게 한다.
- 시스템 지시에 `coupang_weeks는 trend에서 쿠팡 매출이 있었던 주의 수`, `전주 데이터가 없어 전주와 비교할 수 없습니다.`, `지금 품절 상태입니다.`, `리드타임이 없어 입고 시점을 알 수 없습니다.`, `ACoS ○%가 손익분기 ACoS ○%보다 높습니다.`가 들어 있다.
- 지시 안에 샘플 SKU(`OF-LAM20`)나 샘플 수량(`1,468`)이 없다(지금 테스트 유지).

### 2. 한 번 다시 시도 (`src/app/api/report/comment/route.ts`)

ARCHITECTURE route 규칙 그대로다. 400 검사와 키·모델 확인은 지금과 같다.
- 요청을 받은 때를 `Date.now()`로 적어 둔다.
- 한 번의 시도: `summarize(input, { apiKey, model, timeoutMs })` → `cleanComment` → 빈 글이면 `empty_comment` → `findUnknownNumbers`가 숫자를 찾으면 `unknown_number` → `actionLinesMatch`가 `false`면 `action_mismatch` → 통과하면 `withActionHeads`를 붙인 글. `summarize`가 예외를 던지면 `summarize_failed`.
- 첫 시도의 `timeoutMs`는 `12_000`.
- 첫 시도가 실패하고 다시 해 볼 수 있는 이유이며, 남은 시간 `27_000 − (Date.now() − 받은 때)`가 `5_000` 이상이면 두 번째 시도를 한다. 그 `timeoutMs`는 `Math.min(15_000, 남은 시간)`.
- 다시 해 볼 수 있는 이유: `summarize_failed` 중 오류의 `status`(숫자)가 없거나 500 이상인 것, `empty_comment`, `unknown_number`, `action_mismatch`. `status`가 400~499이면 다시 하지 않는다(429 한도 초과, 404 없는 모델 등).
- 두 번째 시도가 성공하면 200 `{ comment }`. 마지막 시도까지 실패하면 지금처럼 502 `{ error: 'ai_unavailable' }`.
- 실패한 시도마다 서버 로그 한 줄: `console.error('[ai-comment]', 원인, 'attempt=1'(또는 'attempt=2'), ...상세)`. 상세는 지금과 같다(`summarize_failed`는 `summarizeErrorDetails`의 결과, `unknown_number`는 모르는 숫자 앞 10개, 그 밖은 없음). 키·요청 본문·응답 전문은 지금처럼 쓰지 않는다. 키·모델이 없을 때의 로그는 지금 그대로(attempt 없이) 둔다.
- `maxDuration = 30`은 그대로 둔다.

테스트를 먼저 쓴다(`route.test.ts`, `summarize`는 지금처럼 목, 본문은 샘플 `toAiInput`, 시간은 `vi.spyOn(Date, 'now')`로 정한다).
- 첫 `summarize`가 `status: 503` 오류로 거부, 둘째가 정상 글 → 200이고 `comment`가 정상 결과다. `summarize`는 2번 불렸고 `timeoutMs`는 차례로 `12_000`, `15_000`이다. `console.error`는 1번, 인자에 `'summarize_failed'`, `'attempt=1'`.
- `status`가 없는 오류(예: 시간 초과 `AbortError`)로 거부 → 다시 시도한다.
- 첫 응답에 모르는 숫자, 둘째 정상 → 200, `console.error`에 `'unknown_number'`, `'attempt=1'`.
- 두 번 모두 `action_mismatch` → 502, `console.error` 2번(`'attempt=1'`, `'attempt=2'`).
- 첫 응답이 빈 글(`cleanComment` 결과가 빈 글), 둘째 정상 → 200.
- `status: 429` 오류 → 502이고 `summarize`는 1번만 불렸다. `status: 404`도 같다.
- 첫 시도 뒤 13초가 지났으면 둘째 `timeoutMs`는 `14_000`이다. 23초가 지났으면(남은 4초) 다시 시도하지 않고 502, `summarize` 1번.
- 키나 모델이 없으면 `summarize`를 부르지 않는다(지금 테스트 유지). 로그에 키·본문이 없다는 지금 테스트도 두 시도 모두에 대해 통과한다.

### 3. 브라우저 시간 제한 (`src/components/AiCommentCard.tsx`)

`fetch`의 `signal: AbortSignal.timeout(20_000)`을 `30_000`으로 바꾼다. 이유: 서버가 두 시도에 최대 27초를 쓰므로 20초에 끊으면 두 번째 시도의 결과를 받지 못한다.

테스트(`AiCommentCard.test.tsx`): `AbortSignal.timeout`이 `30_000`으로 한 번 불린다(지금 `20_000` 테스트를 바꾼다).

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
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (외부 AI 호출은 `src/services`·`src/app/api`에서만, `server-only`, 키 값을 로그·응답에 쓰지 않음, `NEXT_PUBLIC_` 금지)
3. 결과에 따라 `phases/15-ai-comment-accuracy/index.json`의 step 6을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 실제 Gemini를 부르는 테스트를 쓰지 마라. 이유: 키가 없어도 build·test가 통과해야 한다(AGENTS.md). `summarize`는 목으로 둔다.
- `.env.local` 등 `.env*` 파일을 만들거나 읽지 마라(`.env.example` 제외). 이유: 키 유출 방지.
- 시스템 지시 글을 줄이거나 바꿔 쓰지 마라. 이유: 2026-12-11 시험으로 정한 원문이다.
- 세 번 이상 부르거나, 400~499 오류를 다시 부르지 마라. 이유: 무료 한도를 아끼고, 같은 결과가 나올 요청에 시간을 쓰지 않는다. step 3의 "자동으로 다시 요청하지 마라"는 이 step의 한 번 다시 시도로 바뀐다.
- 검사에 걸린 응답을 고쳐서 돌려주지 마라. 이유: 고치지 않고 다시 부르거나 502로 보낸다.
- `lib/report/ai.ts`, `types`, `DataProvider`, 다른 화면 컴포넌트는 고치지 마라. 이유: step 5에서 끝났다.
- 기존 테스트를 지우거나 약하게 만들지 마라.
