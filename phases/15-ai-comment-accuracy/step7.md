# Step 7: review-fixes-2

PR #27 3차 코드 리뷰와 2026-12-11 시험에서 나온 문제를 고친다. 할 일 줄의 이유를 구하는 규칙(`src/lib/report/ai.ts`)과 브라우저의 요청 시간 제한(`src/components/AiCommentCard.tsx`)이다. 기준 문서는 이번에 고친 DATA_SPEC "할 일 줄"과 ARCHITECTURE "오류 처리" 표의 AI 행이다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "AI 코멘트 (5순위)" > "할 일 줄"(조건 4, "이유" 규칙 ①~④, 이름만 쓴 줄, 예)
- `/docs/ARCHITECTURE.md`의 "오류 처리" 표 AI 행(브라우저 35초)
- `/src/lib/report/ai.ts`의 `withoutLeadingSku`, `actionReason`, `actionTitle`, `actionLinesMatch`, `withActionHeads`
- `/src/lib/report/ai.test.ts`
- `/src/app/api/report/comment/route.test.ts`(재시도 테스트)
- `/src/components/AiCommentCard.tsx`와 `AiCommentCard.test.tsx`

## 작업

테스트를 먼저 쓰고, 그다음 고친다.

### 1. SKU 뒤 `상품`과 대시 지우기 (`withoutLeadingSku`)

문제: AI가 `1. OF-LAM20 상품은 지금 품절 상태입니다.`로 쓰면 SKU만 지워져 화면에 `1. OF-LAM20 1,468개 발주 — 상품은 지금 품절 상태입니다.`가 나온다(시험 원문 90개 중 4개). `1. OF-LAM20 — 오늘 …`이면 `… 발주 — — 오늘 …`이 된다.

고칠 것: DATA_SPEC "이유" 규칙 ①~④. 지금 ①·②에 더해, 맨 앞 SKU 뒤가
- ③ 공백, `상품`, ②의 글자(`은`·`는`·`이`·`가`·`을`·`를`·`의`·`도`·`에`·`와`·`과`·`:`·`,`) 한 개(없어도 된다) 다음에 공백이나 글 끝이거나
- ④ 공백(없어도 된다), `—`·`–`·`-`·`:` 중 하나 다음에 공백이나 글 끝이면

SKU와 그 뒤에 붙은 것, 뒤 공백을 지운다. 참고 정규식(SKU를 뗀 나머지 앞부분에 맞춘다): `/^(?:\s*[—–:-](?=\s|$)|(?:\s+상품)?[은는이가을를의도에와과:,]?(?=\s|$))\s*/`.

테스트(`withActionHeads`, actions `[{ kind: '발주', sku: 'OF-LAM20', suggested_qty: '1,468', … }]`):
- `1. OF-LAM20 상품은 지금 품절 상태입니다.` → `1. OF-LAM20 1,468개 발주 — 지금 품절 상태입니다.`
- `1. OF-LAM20 상품의 재고가 없습니다.` → `1. OF-LAM20 1,468개 발주 — 재고가 없습니다.`
- `1. OF-LAM20 상품 재고가 없습니다.` → `1. OF-LAM20 1,468개 발주 — 재고가 없습니다.`
- `1. OF-LAM20 상품명은 코팅 시트입니다.` → `1. OF-LAM20 1,468개 발주 — 상품명은 코팅 시트입니다.`(`상품` 뒤가 ②의 글자·공백이 아니다)
- `1. OF-LAM20 — 오늘 발주해도 약 31일 품절이 예상됩니다.` → `1. OF-LAM20 1,468개 발주 — 오늘 발주해도 약 31일 품절이 예상됩니다.`
- `1. OF-LAM20 - 오늘 발주해도 약 31일 품절이 예상됩니다.`도 위와 같은 결과.
- `1. OF-LAM20-B 재고가 없습니다.` → `1. OF-LAM20 1,468개 발주 — OF-LAM20-B 재고가 없습니다.`(기호 뒤에 공백이 없어 지우지 않는다)
- 광고 축소(`AR-PST48`) 줄 `2. AR-PST48 상품은 ACoS 65.0%가 손익분기 ACoS 41.5%보다 높습니다.` → `2. AR-PST48 광고 축소 — ACoS 65.0%가 손익분기 ACoS 41.5%보다 높습니다.`
- 기존 테스트(`OF-LAM20은 …`, `OF-LAM20을 …`, `OF-LAM20: …`, `OF-LAM20이번 주…`(지우지 않음), `OF-LAM200 …`(지우지 않음), 머리를 직접 쓴 줄)는 그대로 통과한다.

### 2. 할 일 이름만 쓴 줄 (`actionReason`)

문제: AI가 `1. OF-LAM20 1,468개 발주`처럼 할 일 이름만 쓰면, 이름 뒤에 기호가 없어 지우지 않는다. 이유가 `1,468개 발주`로 남아 `actionLinesMatch`가 `true`가 되고, 화면에 `1. OF-LAM20 1,468개 발주 — 1,468개 발주`가 나온다.

고칠 것: DATA_SPEC "이유" 규칙. 1번 규칙으로 SKU를 뗀 글이 할 일 이름(`actionTitle`)으로 시작하고, 이름 뒤가 비었거나 공백·`.`·`—`·`–`·`-`·`:`뿐이면 이유는 빈 글(`''`)이다. 이름 뒤에 기호가 있으면 지금처럼 기호까지 지우고, 그 밖에는 지우지 않는다. `actionLinesMatch`와 `withActionHeads`는 지금처럼 같은 함수로 이유를 구한다.

테스트(`actionLinesMatch`, 샘플 입력의 actions 3개, 해석 한 줄 + 번호 줄 3개 중 1번 줄만 바꾼다):
- `1. OF-LAM20 1,468개 발주` → `false`
- `1. OF-LAM20 1,468개 발주.` → `false`
- `1. 1,468개 발주` → `false`
- `1. OF-LAM20 상품` → `false`
- `1. OF-LAM20 —` → `false`
- `1. OF-LAM20 상품은 지금 품절 상태입니다.` → `true`
- `1. OF-LAM20 — 오늘 발주해도 약 31일 품절이 예상됩니다.` → `true`
- 광고 축소 줄 `2. AR-PST48 광고 축소` → `false`, `2. AR-PST48 광고 축소가 필요합니다.` → `true`(지우지 않는다, 기존 규칙)
- `suggested_qty`가 `—`인 발주(이름 `발주`) 줄 `1. HO-COVER 발주` → `false`

라우트 테스트(`route.test.ts`, 테스트만 더한다): 첫 `summarize` 응답의 1번 줄이 `1. OF-LAM20 1,468개 발주`(이름만), 둘째가 정상 → 200이고 `comment`는 둘째 결과다. `console.error` 1번, 인자에 `'action_mismatch'`, `'attempt=1'`.

### 3. 브라우저 시간 제한 (`src/components/AiCommentCard.tsx`)

`fetch`의 `signal: AbortSignal.timeout(30_000)`을 `35_000`으로 바꾼다. 이유: 서버는 Gemini에 최대 27초를 쓰고 함수 제한은 30초다. 콜드 스타트·네트워크 시간을 더해도 서버의 답(성공이나 502)이 브라우저가 끊기 전에 오게 한다.

테스트(`AiCommentCard.test.tsx`): `AbortSignal.timeout`이 `35_000`으로 한 번 불린다(지금 `30_000` 테스트를 바꾼다).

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
3. 결과에 따라 `phases/15-ai-comment-accuracy/index.json`의 step 7을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `src/lib/report/ai.ts`·`ai.test.ts`, `src/components/AiCommentCard.tsx`·`AiCommentCard.test.tsx`, `src/app/api/report/comment/route.test.ts`(테스트 추가만) 말고는 고치지 마라(`route.ts`, `services/gemini.ts`와 시스템 지시, `types`, 다른 화면, 문서). 이유: 리뷰에서 나온 것만 고치는 step이다.
- `findSkuMatches`, `findUnknownNumbers`, `cleanComment`, `withProductNames`의 동작을 바꾸지 마라. 이유: 이번 문제와 관계없다.
- 이유가 빈 줄을 고쳐서(예: 이름을 이유로 남기기) 통과시키지 마라. 이유: DATA_SPEC은 `false`(라우트가 다시 부르고, 그래도 같으면 502)로 정했다.
- 대시(`-`) 뒤에 공백이 없는 경우까지 지우지 마라. 이유: `OF-LAM20-B`처럼 SKU에 이어진 글을 자르게 된다.
- `.env.local` 등 `.env*` 파일을 만들거나 읽지 마라(`.env.example` 제외). 이유: 키 유출 방지.
- 기존 테스트를 지우거나 약하게 만들지 마라.
