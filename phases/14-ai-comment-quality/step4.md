# Step 4: card-names

AI 코멘트 카드가 라우트의 응답을 받으면 SKU 뒤에 상품명을 붙여 저장한다. 화면, 엑셀, 메신저용 글에 상품명이 붙은 코멘트가 나온다. 상품명은 서버로 보내지 않는다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/ARCHITECTURE.md`의 "데이터 흐름" 리포트 줄(`withProductNames → aiComment`)
- `/docs/DATA_SPEC.md`의 "AI 코멘트 (5순위)" > "상품명 붙이기", "보여 주는 곳"
- `/docs/DESIGN.md`의 "AI 코멘트 카드 (5순위)"
- `/src/components/AiCommentCard.tsx`와 `AiCommentCard.test.tsx`
- `/src/lib/report/ai.ts`의 `productNames`, `withProductNames`
- `/src/app/report/page.tsx`와 `page.test.tsx`

## 작업

1. `AiCommentCard`에서 200 응답의 `comment`가 빈 글이 아니면 `withProductNames(comment, productNames(report))`로 바꾼 글을 `setAiComment(…, report)`에 넘긴다. 요청을 보낸 `report`로 이름을 만든다(응답이 늦게 와도 같다).
2. 요청 본문은 지금처럼 `toAiInput(report, trend)`다. 상품명을 본문에 넣지 마라.
3. 그 밖의 동작(만드는 중, 실패와 [다시 시도], 늦은 응답 무시, 고지 문구, `whitespace-pre-line`)은 그대로 둔다.

테스트를 먼저 쓴다.
- 카드(`AiCommentCard.test.tsx`): 라우트 응답이 `'원인 해석.\n1. OF-LAM20은 발주한다.'`이면 화면의 코멘트는 `'원인 해석.\n1. OF-LAM20(코팅 시트 20매)은 발주한다.'`이다(샘플 리포트 기준 이름). 요청 본문에 샘플 상품명이 없다.
- 리포트 페이지(`page.test.tsx`): 같은 응답으로 코멘트를 만든 뒤, 메신저용 글의 `[AI 코멘트 …]` 절에 상품명이 붙은 글이 들어간다.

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
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (AI 출력과 상품명은 텍스트로만 렌더링, `dangerouslySetInnerHTML` 금지, 서버로 상품명을 보내지 않음)
3. 결과에 따라 `phases/14-ai-comment-quality/index.json`의 step 4를 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 라우트, `services/gemini`, `lib/report`의 함수는 고치지 마라. 이유: 앞 step에서 끝났다.
- `DataProvider`의 `aiComment` 규칙(만든 리포트에만 붙음, 데이터·설정이 바뀌면 지움)을 바꾸지 마라.
- 카드 모양, 버튼 이름, 고지 문구를 바꾸지 마라. 이유: DESIGN·UX_GUIDE에 정해져 있다.
- 기존 테스트를 지우거나 약하게 만들지 마라.
