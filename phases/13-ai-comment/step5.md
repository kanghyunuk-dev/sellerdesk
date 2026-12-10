# Step 5: review-fixes

리뷰에서 나온 세 가지를 고친다.
- 가져오기와 AI 라우트의 SKU 길이 규칙을 맞춘다.
- 라우트에 본문 크기 제한과 함수 시간을 둔다.
- 라우트의 실패 원인을 서버 로그에 남긴다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`: `src/lib/import/`는 예외를 던지지 않는다.
- `/docs/DATA_SPEC.md`의 "입력 검증" 표: 새로 생긴 `sku` 행(100자 이하)과 "오류 행" 행의 문구.
- `/docs/ARCHITECTURE.md`의 "모듈 경계" route: 본문 16KB, 로그, `maxDuration = 30`.
- Next.js 라우트 설정 문서: `node_modules/next/dist/docs/app/api-reference/file-conventions/route-segment-config/maxDuration.md`.
- `/src/lib/import/schema.ts`, `values.ts`, `read.ts`와 테스트: `sku` 열은 모두 `type: 'text'`다. 정산은 `required: false`다.
- `/src/app/api/report/comment/route.ts`와 `route.test.ts`

## 작업

### 1. 가져올 때 SKU 길이 검사 (`src/lib/import/`)

`sku` 값이 앞뒤 공백을 지운 뒤 100자를 넘으면 그 행은 오류다.
- 문구는 다른 값 오류와 같다. 예: `3행: sku 값이 올바르지 않습니다`.
- 한 행에 틀린 값이 여럿이면 지금처럼 양식 순서로 이어 쓴다.
- 6가지 양식의 `sku` 열 모두에 적용한다. 정산의 선택 `sku`도 값이 있으면 같다.
- 100자 이하는 지금처럼 받는다. 공백만 있는 선택 `sku`는 지금처럼 `null`이다.
- 구현 방법은 정해 두지 않는다. 예: `sku` 전용 `ValueType`을 더하거나, 열 정의에 최대 길이를 두는 방식. 기존 구조에 맞춰 정한다.
- 예외를 던지지 마라. 오류는 지금처럼 결과 객체의 `errors`에 담는다.

테스트를 먼저 쓴다.
- 100자 `sku`는 받는다.
- 101자 `sku`는 그 행만 `n행: sku 값이 올바르지 않습니다`로 빠진다.
- 정산의 101자 `sku`도 같다.
- 기존의 샘플 CSV 왕복 테스트(오류 0건)가 그대로 통과한다.

### 2. 라우트 (`src/app/api/report/comment/route.ts`)

- `export const maxDuration = 30;`을 더한다.
- 본문 크기 제한: `request.json()` 대신 `await request.text()`로 먼저 읽는다.
  - 길이가 16KB를 넘으면 400 `{ error: 'invalid_input' }`이다. 기준은 `new TextEncoder().encode(text).length > 16 * 1024`이다.
  - 16KB 이하면 `JSON.parse`한다. 실패하면 지금처럼 400이다.
- 실패 로그:
  - 지금의 `aiUnavailable(reason)`은 원인 종류만 쓴다. `summarize`가 던진 경우에는 오류의 `name`, `status`(있으면), `message`를 같은 한 줄에 더한다. 예: `console.error('[ai-comment]', 'summarize_failed', name, status, message)`.
  - `message`는 300자까지만 쓴다.
  - 응답 본문은 지금처럼 정확히 `{ error: 'ai_unavailable' }`이다.
  - 키, 입력 본문, AI 응답 전문은 로그에 쓰지 마라.
- 그 밖의 검증 규칙과 400·502·200 조건은 바꾸지 마라.

테스트를 먼저 쓴다(`route.test.ts`에 추가).
- 16KB를 넘는 본문은 400이고, `summarize`가 불리지 않는다.
- 정상 입력은 지금처럼 200이다.
- `summarize`가 `Object.assign(new Error('model overloaded'), { status: 503 })`로 reject하면:
  - 응답은 502 `{ error: 'ai_unavailable' }`다.
  - `console.error`가 `'summarize_failed'`, `503`, `'model overloaded'`를 받는다. `vi.spyOn(console, 'error')`로 확인한다.
  - 같은 호출의 인자에 API 키 값(`vi.stubEnv`로 넣은 값)이 없다.
- `maxDuration`이 `30`으로 export된다.

## Acceptance Criteria

```bash
npm run lint    # ESLint 에러 없음
npm run build   # 컴파일 에러 없음 (키 없이 통과해야 한다)
npm run test    # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가?
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`lib/import`는 예외를 던지지 않음, 키를 로그·응답에 넣지 않음)
3. 결과에 따라 `phases/13-ai-comment/index.json`의 step 5를 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 실제 Gemini API를 부르지 마라. `.env*` 파일(`.env.example` 말고)을 만들거나 읽지 마라. 이유: 키는 사용자가 관리하고, 테스트는 mock으로 한다.
- `cleanComment`, `toAiInput`, 서비스 지시문, 카드 컴포넌트, `DataProvider`는 고치지 마라. 이유: 이번 수정 범위가 아니고, 브라우저 확인을 통과했다.
- 라우트의 SKU 검증(1~100자)을 바꾸지 마라. 이유: 가져오기 쪽을 이 규칙에 맞추는 것이 이번 수정이다.
- 기존 테스트를 지우거나 약하게 만들지 마라.
