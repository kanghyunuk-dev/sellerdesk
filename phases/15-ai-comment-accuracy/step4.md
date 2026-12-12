# Step 4: review-fixes

PR #27 코드 리뷰에서 나온 문제 3가지를 고친다. 모두 `src/lib/report/ai.ts`의 SKU 찾기와 할 일 줄 처리다. 기준 문서는 이번에 고친 DATA_SPEC이다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "AI 코멘트 (5순위)" > "할 일 줄"(조건 4와 "이유" 규칙), "상품명 붙이기"의 "SKU로 보는 곳"(숫자로만 된 SKU 뒤의 단위)
- `/src/lib/report/ai.ts`의 `findSkuMatches`, `findUnknownNumbers`, `actionLinesMatch`, `withoutLeadingSku`, `withActionHeads`, `withProductNames`
- `/src/lib/report/ai.test.ts`

## 작업

테스트를 먼저 쓰고(`ai.test.ts`), 그다음 고친다.

### 1. 숫자로만 된 SKU 뒤의 단위 (`findSkuMatches`)

문제: SKU가 `31`처럼 숫자로만 되어 있으면 `약 31일 품절`의 `31`을 SKU로 본다. 그래서 `actionLinesMatch`가 맞는 코멘트를 `false`로 보고(라우트 502가 되풀이된다), `withProductNames`는 `약 31(상품명)일`로 만든다.

고칠 것: 숫자로만 된 SKU(`/^\d+$/`) 바로 뒤 글자가 단위 `원`·`%`·`일`·`개`·`주`·`배`·`건`·`회`·`명`·`년`·`월` 중 하나면 그 자리는 SKU로 보지 않는다. 지금 있는 숫자 규칙(`,000`·`.5`·`/1`, 날짜 `/` 뒤)과 같은 곳에 더한다. 숫자로 시작하지만 숫자만은 아닌 SKU(`3M-TAPE`)는 바꾸지 않는다.

테스트:
- movers에 SKU `31`, actions[0]이 `OF-LAM20` 발주인 입력에서 `1. 오늘 발주해도 약 31일 품절이 예상됩니다.` → `actionLinesMatch`가 `true`.
- `withProductNames('약 31일 품절, 36개 부족, 5% 증가', new Map([['31', '가'], ['36', '나'], ['5', '다']]))` → 글이 그대로다.
- `withProductNames('31은 재고가 없습니다.', new Map([['31', '가']]))` → `31(가)은 재고가 없습니다.`
- `findUnknownNumbers`: 입력 값에 `오늘 발주해도 약 31일 품절`이 있고 SKU `31`이 있을 때, `약 31일 품절` → `[]`. 입력에 없는 `약 47일`(SKU `47`) → `["47"]`.

### 2. 할 일 줄 맨 앞 SKU 지우기 (`withoutLeadingSku`)

문제: 조사 `은·는·이·가·의`와 공백만 받아서 `OF-LAM20을 …`은 그대로 남아 머리와 SKU가 두 번 나온다. 조사 뒤 공백을 요구하지 않아 `OF-LAM20이번 주 …`가 `번 주 …`로 잘린다.

고칠 것: DATA_SPEC "이유" 규칙대로, 맨 앞 SKU 뒤가 ① 공백이나 글 끝, 또는 ② `은`·`는`·`이`·`가`·`을`·`를`·`의`·`도`·`에`·`와`·`과`·`:`·`,` 한 글자 다음에 공백이나 글 끝일 때만, SKU·그 글자·뒤 공백을 지운다.

테스트(`withActionHeads`, 발주 `OF-LAM20` `suggested_qty: '1,468'`):
- `1. OF-LAM20을 오늘 발주해야 합니다.` → `1. OF-LAM20 1,468개 발주 — 오늘 발주해야 합니다.`
- `1. OF-LAM20: 오늘 발주해도 약 31일 품절이 예상됩니다.` → `… — 오늘 발주해도 약 31일 품절이 예상됩니다.`
- `1. OF-LAM20이번 주에 품절됩니다.` → `1. OF-LAM20 1,468개 발주 — OF-LAM20이번 주에 품절됩니다.`(지우지 않는다)
- 기존 `OF-LAM20은 …`, `OF-LAM200 …`(지우지 않음) 테스트는 그대로 통과한다.

### 3. 이유가 빈 번호 줄 (`actionLinesMatch`)

문제: `1. OF-LAM20`처럼 이유가 없는 줄이 통과해 `1. OF-LAM20 1,468개 발주 — `로 끝난다.

고칠 것: DATA_SPEC "할 일 줄" 조건 4. 번호 줄에서 번호를 떼고 2번의 규칙으로 맨 앞 자기 SKU를 뗀 이유가 빈 글(공백뿐 포함)이면 `false`. 이유를 구하는 코드는 `withActionHeads`와 같은 함수를 쓴다.

테스트:
- 해석 한 줄 + `1. OF-LAM20` + 나머지 두 줄은 정상 → `false`.
- 해석 한 줄 + `1. OF-LAM20:` → `false`.
- 정상 세 줄 → `true`(기존 테스트).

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
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib/**`에서 react·next import 금지, 순수 함수)
3. 결과에 따라 `phases/15-ai-comment-accuracy/index.json`의 step 4를 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `src/lib/report/ai.ts`와 `ai.test.ts` 말고는 고치지 마라(라우트, `services/gemini.ts`, 화면, `markdown.ts`·`workbook.ts`, 문서). 이유: 리뷰에서 나온 세 가지만 고치는 step이다.
- 단위 규칙을 숫자로만 된 SKU 말고 다른 SKU에 적용하지 마라. 이유: `OF-LAM20일`처럼 영문 SKU 뒤에 붙은 글자는 수량이 아니다.
- 이유가 빈 줄을 고쳐서(예: ` — ` 빼기) 통과시키지 마라. 이유: DATA_SPEC은 `false`(라우트 502)로 정했다. 이유 없는 할 일 줄은 AI가 할 일을 하지 않은 것이다.
- 기존 테스트를 지우거나 약하게 만들지 마라.
