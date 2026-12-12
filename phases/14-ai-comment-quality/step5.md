# Step 5: review-fixes

PR #26 리뷰와 실제 키로 한 브라우저 확인에서 나온 것을 고친다.
- 숫자 확인이 숫자로만 된 SKU 때문에 맞는 코멘트를 실패시키는 문제
- 쉼표 뒤 SKU에 상품명이 붙지 않는 문제
- AI가 영어 키 이름(`days_of_cover가 9일`)을 문장에 쓰는 문제
- 증감률 함수 중복

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "AI 코멘트 (5순위)" > "AI에게 주는 지시"(이름 항목), "숫자 확인" 3, "상품명 붙이기"의 "SKU로 보는 곳". 이번에 바뀐 곳이다.
- `/src/lib/report/ai.ts`와 `ai.test.ts`: `findUnknownNumbers`, `withProductNames`, 내부 `changeRate`
- `/src/lib/metrics/sku.ts`의 `changeRate`(지금은 export하지 않음)
- `/src/services/gemini.ts`와 `gemini.test.ts`

## 작업

### 1. SKU로 보는 곳 (`lib/report/ai.ts`)

`withProductNames`와 `findUnknownNumbers`가 같은 규칙으로 코멘트 안의 SKU 자리를 찾게 한다(내부 함수 하나로 둔다).
- 앞 글자가 없거나 영문·숫자·`-`·`_`·`$`가 아니어야 한다. 앞 글자가 `,`·`.`이면 SKU가 숫자로 시작할 때만 SKU로 보지 않는다.
- 뒤 글자가 없거나 영문·숫자·`-`·`_`·`(`가 아니어야 한다.
- 겹치면 긴 SKU를 쓴다(지금과 같다).

### 2. `findUnknownNumbers`

- SKU를 `replaceAll`로 아무 데서나 지우지 말고, 1의 SKU 자리만 공백 하나로 바꾼다.
- 줄 맨 앞의 번호는 `1. `과 `1) `을 모두 뺀다(`/^\d+[.)] /gm`).
- 그 밖의 규칙(숫자 패턴, 허용 목록, 순서·중복)은 그대로 둔다.

### 3. 증감률 하나로

`src/lib/metrics/sku.ts`의 `changeRate`를 export하고 `ai.ts`의 아마존·쿠팡 매출 증감과 `movers`의 매출 증감에 그것을 쓴다. `ai.ts`의 내부 `changeRate`는 지운다. 결과 값은 바뀌지 않아야 한다(기존 `toAiInput` 테스트가 그대로 통과).

### 4. 시스템 지시 (`services/gemini.ts`)

`SYSTEM_INSTRUCTION`의 "규칙:" 목록에서 `- SKU는 코드로만 부른다.`로 시작하는 줄 바로 앞에 아래 한 줄을 그대로 넣는다. 다른 줄은 바꾸지 마라.

```
- 입력의 영어 키 이름(acos, days_of_cover, movers 등)을 글에 쓰지 않는다. 우리말로 부른다: acos는 ACoS, break_even_acos는 손익분기 ACoS, ad_spend는 광고비, ad_sales는 광고 매출, available은 가용 재고, inbound는 입고 예정, daily_demand는 하루 판매량, days_of_cover는 소진 예상, lead_time은 리드타임, threshold는 발주 기준 일수, suggested_qty는 제안 발주량, moq는 최소 발주량, expected_date는 입고 예정일, confirmed_qty는 확정 수량, received_qty는 입고 수량, shortfall_qty는 부족 수량, days_overdue는 지연 일수, revenue는 매출, profit은 순이익, margin은 마진율. movers, kpis, trend 같은 묶음 이름도 쓰지 않는다.
```

테스트를 먼저 쓴다.
- `findUnknownNumbers`:
  - 입력 SKU가 `100`이고 입력에 `100,000원`이 있으면, 코멘트 `100은 매출 100,000원이다` → `[]`.
  - 입력 SKU가 `12`이고 입력에 `12/1~12/7`이 있으면, 코멘트 `12/1~12/7 주에 12의 매출이 늘었다` → `[]`.
  - 입력 SKU가 `12`이고 입력에 `125`가 없으면, 코멘트 `12는 125개 팔렸다` → `['125']`.
  - `1) `로 시작하는 줄의 번호는 잡지 않는다.
- `withProductNames`: `A-01,B-02 광고를 줄인다` → 두 SKU 모두 이름이 붙는다. `합계는 감소.B-02는` → `B-02`에 붙는다. SKU `007`은 `1,007원`·`0.007` 안에서 붙지 않는다(기존 테스트 유지).
- `gemini.test.ts`: 시스템 지시가 새 글과 같다.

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
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib/**`에서 react·next import 금지, 계산은 lib 순수 함수)
3. 결과에 따라 `phases/14-ai-comment-quality/index.json`의 step 5를 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 숫자 확인에 실패했을 때 다시 부르기(재시도)나 작은 숫자 허용을 넣지 마라. 이유: 입력에 없는 숫자는 막는다는 결정이고, 사용자는 [다시 시도]를 쓴다.
- `toAiInput`의 입력 모양과 값, 라우트 스키마, 카드, `cleanComment`는 바꾸지 마라.
- 실제 Gemini API를 부르지 마라. `.env.example` 말고 `.env*` 파일을 만들거나 읽지 마라.
- 기존 테스트를 지우거나 약하게 만들지 마라.
