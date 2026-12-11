# Step 2: comment-lines

AI 응답을 다듬는 lib 함수 세 가지를 만든다. 해석 줄을 한 문장씩 나누고(`cleanComment`), 할 일 번호 줄이 할 일과 맞는지 확인하고(`actionLinesMatch`), 번호 줄 앞에 코드가 정한 머리(SKU·수량·할 일)를 붙인다(`withActionHeads`). 라우트에 연결하는 것은 step 3이다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/ARCHITECTURE.md`의 "모듈 경계" lib/report(`cleanComment`, `actionLinesMatch`, `withActionHeads`)
- `/docs/DATA_SPEC.md`의 "AI 코멘트 (5순위)" > "응답 정리", "할 일 줄", "상품명 붙이기"의 "SKU로 보는 곳". 이 step의 기준이다.
- `/src/types/index.ts`의 `AiInput`, `AiAction`(step 1에서 바꿨다)
- `/src/lib/report/ai.ts`와 `ai.test.ts`: `cleanComment`, 내부 `findSkuMatches`(SKU로 보는 곳), `findUnknownNumbers`
- `/src/lib/report/markdown.ts`·`workbook.ts`와 그 테스트: 저장된 코멘트를 `cleanComment`로 다시 정리하는 곳

## 작업

### 1. `cleanComment(text)` 해석 문장 줄바꿈

DATA_SPEC "응답 정리"의 3번을 더한다. 번호 줄(`/^\d+[.)] /`)이 아닌 줄은 `다.` 뒤의 공백(하나 이상)에서 나눠 한 문장을 한 줄로 만든다. 번호 줄은 나누지 않는다. 나머지 단계(줄 구분 문자, 기호, 빈 줄)는 그대로다. 같은 글을 두 번 정리해도 결과가 같아야 한다.

테스트를 먼저 쓴다(`ai.test.ts`).
- `매출이 줄었습니다. 쿠팡 입고가 없는 주입니다.\n1. 오늘 발주해도 약 31일 품절이 예상됩니다. 리드타임이 40일입니다.` → `매출이 줄었습니다.\n쿠팡 입고가 없는 주입니다.\n1. 오늘 발주해도 약 31일 품절이 예상됩니다. 리드타임이 40일입니다.`
- `38.2%`, `$467.84`처럼 숫자 안의 마침표에서는 나누지 않는다.
- `cleanComment(cleanComment(x)) === cleanComment(x)`.
- 기존 `cleanComment` 테스트는 그대로 통과한다.

### 2. `actionLinesMatch(comment: string, input: AiInput): boolean`

DATA_SPEC "할 일 줄"의 세 조건을 모두 만족하면 `true`.
1. 번호 줄 수 === `input.actions.length`.
2. 첫 번호 줄 뒤에 번호 줄이 아닌 줄이 없다.
3. k번째 번호 줄에서 입력의 모든 SKU(`movers`와 `actions`의 `sku`)를 `findSkuMatches`로 찾았을 때 모두 `input.actions[k].sku`다. SKU가 없는 줄은 괜찮다.

테스트를 먼저 쓴다. 샘플 입력(`toAiInput`)의 actions(OF-LAM20, AR-PST48, PE-GRIP)로:
- 해석 두 줄 + 번호 줄 3개(각 줄에 SKU 없음, 또는 자기 SKU만) → `true`.
- 번호 줄 2개 또는 4개 → `false`. actions가 `[]`인데 번호 줄이 있음 → `false`. actions `[]`이고 번호 줄 없음 → `true`.
- 번호 줄 사이에 번호 없는 줄 → `false`.
- 1번 줄에 `OF-LAM100`(actions에는 없고 movers에만 있는 SKU) → `false`. 2번 줄에 `OF-LAM20` → `false`.
- `OF-LAM20 1,468개` 같은 금액·수량 안의 숫자처럼 "SKU로 보는 곳"이 아닌 글자는 SKU로 세지 않는다(숫자로만 된 SKU가 있는 입력으로 확인).

### 3. `withActionHeads(comment: string, actions: AiAction[]): string`

DATA_SPEC "할 일 줄"을 따른다. k번째 번호 줄을 `` `${k + 1}. ${머리} — ${이유}` ``로 바꾼다.
- 머리: 발주 `` `${sku} ${suggested_qty}개 발주` ``(`suggested_qty`가 `—`이면 `` `${sku} 발주` ``), 광고 축소 `` `${sku} 광고 축소` ``, 쿠팡 미납 `` `${sku} 쿠팡 입고 일정 확인` ``.
- 이유: 번호(`/^\d+[.)] /`)를 뗀 줄. 그 줄이 자기 SKU로 시작하고 바로 뒤가 조사(`은`·`는`·`이`·`가`·`의`)나 공백이면, SKU·조사와 뒤 공백을 지운다. `OF-LAM200`처럼 SKU 뒤에 다른 글자가 이어지면 지우지 않는다.
- 번호 줄이 아닌 줄은 그대로 둔다. 번호 줄이 actions보다 많으면 남는 줄은 그대로 둔다(라우트는 `actionLinesMatch`로 먼저 막는다).

테스트를 먼저 쓴다.
- `1. OF-LAM20은 오늘 발주해도 약 31일 품절이 예상됩니다.` + 발주 `OF-LAM20`, `suggested_qty: '1,468'` → `1. OF-LAM20 1,468개 발주 — 오늘 발주해도 약 31일 품절이 예상됩니다.`
- `2) 광고 손실 236,462원이 발생했습니다.` + 광고 축소 `AR-PST48` → `2. AR-PST48 광고 축소 — 광고 손실 236,462원이 발생했습니다.`(번호를 다시 매긴다)
- 쿠팡 미납 → `PE-GRIP 쿠팡 입고 일정 확인 — …`, `suggested_qty: '—'` → `OF-LAM20 발주 — …`.
- 해석 줄은 바뀌지 않는다.
- 결과에 `withProductNames`를 쓰면 머리의 SKU 뒤에 상품명이 붙는다(`OF-LAM20(코팅 시트 20매) 1,468개 발주 — …`).

## Acceptance Criteria

```bash
npm run lint    # ESLint 에러 없음
npm run build   # 컴파일 에러 없음
npm run test    # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (함수는 `src/lib/report/ai.ts`에서 export)
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib/**`에서 react·next import 금지, 순수 함수)
3. 결과에 따라 `phases/15-ai-comment-accuracy/index.json`의 step 2를 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 라우트(`route.ts`)와 `services/gemini.ts`는 고치지 마라. 이유: step 3의 범위다.
- SKU 위치를 `indexOf`·`replaceAll`로 따로 찾지 마라. 이유: `findSkuMatches`의 "SKU로 보는 곳" 규칙(금액 안의 숫자, 긴 SKU 우선)과 달라지면 숫자 확인·상품명 붙이기와 결과가 어긋난다.
- 해석 줄을 `다.`가 아닌 곳(`요.`, `?`, 숫자 안의 `.`)에서 나누지 마라. 이유: DATA_SPEC 규칙이고, 숫자를 깨뜨리면 안 된다.
- `toMarkdown`, `toWorkbook`, 화면 컴포넌트는 고치지 마라. 이유: 이미 `cleanComment`를 거치므로 따로 바꿀 것이 없다(테스트 기대값이 줄바꿈 때문에 달라지면 기대값만 고친다).
- 기존 테스트를 지우거나 약하게 만들지 마라.
