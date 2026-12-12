# Step 2: comment-route

유일한 서버 API `POST /api/report/comment`를 만든다. 입력을 zod로 검사하고, 요청 때 환경변수를 읽어 `summarize`를 부른 뒤, `cleanComment`로 정리해 돌려준다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/ARCHITECTURE.md`의 다음 부분:
  - "모듈 경계"의 route. 400·502·200 조건이 모두 적혀 있다.
  - "패턴" 표의 환경변수 규칙.
  - "오류 처리"의 AI 행.
  - "테스트" 표.
- `/docs/DATA_SPEC.md`의 "AI 코멘트 (5순위)"
- Next.js 16 라우트 핸들러 문서: `node_modules/next/dist/docs/app/api-reference/file-conventions/route.md`
- `/src/services/gemini.ts`와 테스트: step 1에서 만든 `summarize(input, { apiKey, model, timeoutMs })`.
- `/src/lib/report/`의 `toAiInput`, `cleanComment`: step 0.
- `/src/types/index.ts`의 `AiInput`

## 작업

### 1. `src/app/api/report/comment/route.ts`

```ts
export async function POST(request: Request): Promise<Response>
```

처리 순서:
1. 본문을 JSON으로 읽는다. 읽지 못하면 400 `{ error: 'invalid_input' }`.
2. zod 스키마로 검사한다. 실패하면 400 `{ error: 'invalid_input' }`.
   - 모든 객체에 `.strict()`를 건다. 최상위와 `week`, `current`, `previous`, `change`, 목록의 각 행 모두다. 정의에 없는 키가 있으면 실패한다.
   - `week.start`와 `week.end`는 `YYYY-MM-DD` 형식의 문자열이다.
   - 숫자는 유한값만 받는다. `AiInput` 타입에서 `null`이 될 수 있는 필드만 `.nullable()`이다.
   - `previous`와 `change`는 객체 또는 `null`이다.
   - `reorder`, `ad_loss`, `overdue`는 각각 최대 10개다.
   - `sku`는 1~100자 문자열이다.
   - 스키마의 결과 타입이 `AiInput`과 맞는지 TypeScript로 확인되게 한다. 예: `z.ZodType<AiInput>` 또는 `satisfies`.
3. 환경변수를 이 시점에 읽는다: `process.env.GEMINI_API_KEY`, `process.env.GEMINI_MODEL`. 하나라도 없거나 빈 문자열이면 `summarize`를 부르지 않고 502 `{ error: 'ai_unavailable' }`.
4. `summarize(input, { apiKey, model, timeoutMs: 15_000 })`를 부른다. 예외가 나면 502 `{ error: 'ai_unavailable' }`.
5. 결과를 `cleanComment`로 정리한다. 빈 글이면 502 `{ error: 'ai_unavailable' }`.
6. 성공하면 200 `{ comment }`.

지킬 것:
- 502 응답 본문은 언제나 정확히 `{ error: 'ai_unavailable' }`이다. 원인, 모델 이름, SDK 오류 문구를 응답에 넣지 마라.
- 실패 원인은 서버 로그에 한 줄만 남긴다. 예: `console.error('[ai-comment]', 원인 종류, error.name, error.message)`.
- 키, 입력 본문, AI 응답 전문은 로그에 쓰지 마라.
- 응답은 `Response.json(...)` 또는 `NextResponse.json(...)`으로 만든다.
- 파일 맨 위나 모듈 범위에서 `process.env`를 읽어 상수로 두지 마라. 이유: 키가 없어도 build가 통과해야 하고, 요청 시점의 값을 써야 한다.

### 2. 테스트 `src/app/api/report/comment/route.test.ts` (먼저 쓴다, node 환경)

준비:
- `vi.mock('server-only', () => ({}))`
- `vi.mock('@/services/gemini', () => ({ summarize: vi.fn() }))`
- 환경변수는 `vi.stubEnv`로 바꾸고, 각 테스트 뒤에 `vi.unstubAllEnvs()`로 되돌린다.
- 요청은 `new Request('http://localhost/api/report/comment', { method: 'POST', body, headers: { 'Content-Type': 'application/json' } })`로 만들어 `POST`를 직접 부른다.
- 정상 입력은 샘플 리포트의 `toAiInput`이다.

200:
- 정상 입력이고 키·모델이 있으면, `summarize`가 `{ apiKey, model, timeoutMs: 15000 }`와 같은 입력으로 불린다.
- 응답은 `cleanComment`를 거친 `{ comment }`다. 예: mock이 `'**A**\n\n- B'`를 돌려주면 `'A\n- B'`.

400 (`summarize`는 불리지 않는다):
- JSON이 아닌 본문.
- 최상위에 모르는 키.
- `current` 안에 모르는 키.
- 목록 행에 `name`이 있음.
- 목록 11개.
- `week.start`가 `2026/11/23`.
- `sku`가 빈 문자열.
- `null`이 될 수 없는 숫자 필드에 `null`이나 문자열.

502:
- 키가 없음. 이때 `summarize`는 불리지 않는다.
- 모델이 없음. 이때도 `summarize`는 불리지 않는다.
- `summarize`가 reject함.
- `summarize`가 공백이나 기호만 돌려줘 `cleanComment` 결과가 빔.
- 모든 502의 본문은 정확히 `{ error: 'ai_unavailable' }`이다.

## Acceptance Criteria

```bash
npm run lint    # ESLint 에러 없음
npm run build   # 컴파일 에러 없음 (키 없이 통과해야 한다)
npm run test    # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/app/api/report/comment/route.ts` 하나만 서버 API)
   - ADR 기술 스택을 벗어나지 않았는가? (zod 검증)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (요청 시점에 환경변수 읽기, 키를 응답·로그에 넣지 않음)
3. 결과에 따라 `phases/13-ai-comment/index.json`의 step 2를 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 실제 Gemini API를 부르지 마라. 이유: 키가 없고, 테스트는 mock으로 한다.
- `.env`, `.env.local` 같은 파일을 만들거나 읽지 마라. 이유: 키는 사용자가 직접 관리한다.
- 라우트 밖(`src/lib/`, 컴포넌트)에서 `@/services/gemini`를 import하지 마라. 이유: services는 `src/app/api/**`에서만 쓴다.
- GET 등 다른 메서드나 다른 API 경로를 만들지 마라. 이유: 서버 API는 이것 하나다.
- 화면 코드와 `DataProvider`는 고치지 마라. 이유: 다음 step들의 범위다.
- 기존 테스트를 지우거나 약하게 만들지 마라.
