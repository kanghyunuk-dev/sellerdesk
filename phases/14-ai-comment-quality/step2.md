# Step 2: numbers-names

AI 코멘트에 쓸 순수 함수 세 개를 `lib/report/ai.ts`에 더한다.
- `findUnknownNumbers`: 코멘트에서 입력에 없는 숫자를 찾는다(라우트가 쓴다).
- `productNames`, `withProductNames`: 코멘트의 SKU 뒤에 상품명을 붙인다(브라우저가 쓴다).

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/ARCHITECTURE.md`의 "모듈 경계" lib/report
- `/docs/DATA_SPEC.md`의 "AI 코멘트 (5순위)" > "숫자 확인", "상품명 붙이기". 이 step의 기준이다.
- `/src/lib/report/ai.ts`와 `ai.test.ts`
- `/src/types/index.ts`의 `AiInput`, `WeeklyReport`

## 작업

### 1. `findUnknownNumbers(comment: string, input: AiInput): string[]`

DATA_SPEC "숫자 확인"을 순서대로 따른다.
1. 숫자 패턴은 `/\d+(?:,\d{3})*(?:\.\d+)?/g`다.
2. 허용 목록: `input` 안의 모든 문자열 값(키가 `sku`인 값은 빼고)에서 뽑은 숫자.
3. 코멘트에서 `input`에 나오는 SKU 코드를 모두 지운다(긴 코드부터). 줄 맨 앞의 번호(`/^\d+\. /m`)를 지운다. 그 뒤 숫자를 뽑는다.
4. 허용 목록에 없는 숫자를 나온 순서대로, 중복 없이 돌려준다. 없으면 `[]`. 예외는 던지지 않는다.

테스트를 먼저 쓴다.
- DATA_SPEC의 예: 입력에 `24,825,330원`, `23.3% 증가`가 있으면 `매출이 23.3% 증가한 24,825,330원` → `[]`, `매출이 25% 늘었다` → `['25']`.
- 줄 맨 앞 `1. `·`2. `의 번호는 숫자로 보지 않는다. 줄 중간의 `3.`이 입력에 없으면 잡는다.
- SKU 코드 안의 숫자(`OF-LAM20`의 `20`)는 숫자로 보지 않는다. 입력의 `sku` 값에만 있는 숫자를 코멘트에 따로 쓰면 잡는다.
- `1,468`과 `1468`은 다르다(입력에 `1,468`만 있으면 `1468`을 잡는다). `$467.84`, `65.0%`, `2026-11-25`, `11/23~11/29` 안의 숫자는 입력에 있으면 통과한다.
- 같은 숫자가 두 번 나오면 한 번만 돌려준다.
- 샘플 리포트의 `toAiInput` 결과와, 그 값을 옮겨 쓴 코멘트 예(DATA_SPEC 형식: 해석 한 문단 + `1. ` 줄)는 `[]`다.

### 2. `productNames(report: WeeklyReport): Map<string, string>`

DATA_SPEC "상품명 붙이기"를 따른다. `sku_rows`, `prev_sku_rows`, `reorder`, `ad_loss`, `overdue` 순서로 보고, `name`이 있는 SKU를 넣는다. 같은 SKU는 처음 본 이름을 쓴다. 이름 안의 줄 구분 문자(CR, LF, U+0085, U+2028, U+2029, `\v`, `\f`)는 앞뒤 공백과 함께 공백 하나로 바꾸고, 앞뒤 공백을 지운다. 빈 이름은 넣지 않는다.

### 3. `withProductNames(comment: string, names: Map<string, string>): string`

각 SKU가 코멘트에 처음 나오는 곳 바로 뒤에 `(상품명)`을 넣는다.
- SKU로 보는 곳: 앞 글자가 없거나 영문·숫자·`-`·`_`·`.`·`,`·`$`가 아니고, 뒤 글자가 없거나 영문·숫자·`-`·`_`·`(`가 아닌 곳.
- 자리는 원래 글에서 모두 찾은 뒤 한 번에 넣는다. 넣은 상품명 안은 다시 찾지 않는다. 두 SKU의 자리가 겹치면 긴 SKU를 쓴다.
- `names`에 없는 SKU나 코멘트에 없는 SKU는 그대로 둔다. 예외는 던지지 않는다.

테스트를 먼저 쓴다(2와 3).
- `OF-LAM20은 … OF-LAM20 …` → 첫 자리에만 `OF-LAM20(코팅 시트 20매)은`.
- `OF-LAM100`이 있는 글에서 SKU `OF-LAM10`은 붙지 않는다. SKU `007`은 `1,007원`·`A007`·`007-B` 안에서 붙지 않고, 글 맨 앞이나 공백 뒤 `007은`에서는 붙는다.
- 이미 `OF-LAM20(`으로 이어지는 자리는 건너뛰고 다음 자리에 붙인다.
- 상품명이 다른 SKU 코드를 포함해도 다시 붙지 않는다.
- `productNames`: 이름에 줄바꿈이 든 SKU는 한 줄 이름이 되고, `name`이 `null`이거나 공백뿐인 SKU는 없다. `prev_sku_rows`에만 있는 SKU도 들어간다.

## Acceptance Criteria

```bash
npm run lint    # ESLint 에러 없음
npm run build   # 컴파일 에러 없음
npm run test    # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/lib/report/ai.ts` 안)
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib/**`에서 react·next import 금지, SKU 키 집계는 `Map`)
3. 결과에 따라 `phases/14-ai-comment-quality/index.json`의 step 2를 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 라우트, `services/gemini`, 컴포넌트는 고치지 마라. 이유: step 3·4의 범위다.
- `toAiInput`과 `cleanComment`의 동작을 바꾸지 마라.
- `withProductNames`가 상품명 말고 다른 글을 바꾸게 하지 마라. 이유: AI가 쓴 숫자와 조사가 그대로 남아야 한다.
- 기존 테스트를 지우거나 약하게 만들지 마라.
