# Step 9: ai-comment

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/CLAUDE.md` (CRITICAL: AI 호출 위치, `server-only`, 환경변수, AI 입력 범위)
- `/docs/ARCHITECTURE.md` (`AiInput` 타입, services/gemini·route 시그니처, 데이터 흐름의 AI 코멘트, 보안, 테스트)
- `/docs/ADR.md` (ADR-007, ADR-008)
- `/docs/PRD.md` (F4·F5의 AI 코멘트 동작과 문구)
- 이전 산출물: `/src/lib/report/weekly.ts`·`markdown.ts`·`workbook.ts`, `/src/providers/DataProvider.tsx`, `/src/components/ReportView.tsx`·`ReportExport.tsx`, `/src/app/report/page.tsx`, `/src/types/index.ts`, `/.env.example`, `/vitest.config.ts`

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

주간 리포트의 [AI 코멘트 생성]을 만든다. `zod`, `@google/genai`, `server-only`를 설치한다. 테스트를 먼저 쓴다.

1. **`src/lib/report/aiInput.ts`** — `toAiInput(report): AiInput`
   - ARCHITECTURE의 `AiInput` 필드만 담는다. **상품명, 캠페인명, 원본 행은 넣지 않는다.** SKU 코드와 집계 수치만.
   - 목록은 각 최대 10개(리포트 순서 그대로). 원화는 정수, 비율은 소수 4자리로 반올림.
   - 테스트: 상품명이 결과 JSON에 없다, 목록 상한, 같은 리포트는 같은 JSON.
2. **`src/services/gemini.ts`** — 첫 줄 `import 'server-only'`.
   - `DEFAULT_GEMINI_MODEL`: Google AI 공식 문서(ai.google.dev)에서 무료 티어로 쓸 수 있는 최신 Flash 계열 모델 ID를 확인해 상수로 둔다. 확인한 모델 ID와 출처를 step summary에 적는다.
   - `summarize(input: AiInput, opts: { apiKey: string; model: string; timeoutMs: number }): Promise<string>` — `@google/genai`의 `GoogleGenAI`로 `generateContent`를 호출한다. SDK 사용법은 설치된 패키지의 타입 정의와 공식 문서로 확인한다(추측 금지).
     - 시스템 지시: "당신은 아마존·쿠팡 셀러의 운영 분석가다. 주어진 JSON의 숫자만 인용해 한국어로 3줄 이내 코멘트를 쓴다: 이번 주 원인 1줄, 다음 할 일 2줄. 주어진 숫자 밖의 숫자를 만들지 않는다. 표와 Markdown 제목을 쓰지 않는다."
     - 사용자 내용: `JSON.stringify(input)`.
     - `timeoutMs` 안에 끝나지 않으면 중단하고 오류를 던진다(AbortSignal 또는 SDK의 타임아웃 옵션). thinking을 지원하는 모델이면 짧은 코멘트이므로 thinking을 끄거나 최소로 둔다.
     - 응답 텍스트를 trim해 돌려준다. 비어 있으면 오류를 던진다.
   - 테스트: `vi.mock('server-only', () => ({}))`, `vi.mock('@google/genai')`로 성공·빈 응답·타임아웃을 확인한다.
3. **`src/app/api/report/summary/route.ts`** — `export async function POST(request: Request)`
   - 본문 텍스트가 20,000자를 넘거나 JSON이 아니면 400 `{ error: 'invalid_input' }`.
   - zod strict object로 `AiInput`을 검증한다: 모르는 키 거부, 배열 최대 10개, SKU 문자열 최대 64자, 숫자는 유한값(필요한 곳은 `nullable`), 날짜는 `YYYY-MM-DD` 정규식. 실패하면 400 `{ error: 'invalid_input' }`.
   - 요청 시점에 `process.env.GEMINI_API_KEY`와 `process.env.GEMINI_MODEL`(없으면 `DEFAULT_GEMINI_MODEL`)을 읽는다. 키가 없으면 502 `{ error: 'ai_unavailable' }`.
   - `summarize(…, { timeoutMs: 15000 })`. 실패하면 502 `{ error: 'ai_unavailable' }`. 응답에 오류 상세를 넣지 않고, 서버 로그에도 키나 입력 전체를 남기지 않는다.
   - 성공하면 200 `{ comment }`.
   - 테스트(`route.test.ts`): `vi.mock('server-only', () => ({}))`, `vi.mock('@/services/gemini')`. 200, 400(모르는 키, 긴 배열, 잘못된 JSON), 502(키 없음, summarize 실패). 테스트 안에서 `process.env`를 바꿨으면 원래대로 되돌린다.
4. **`DataProvider` 확장** — `aiComment: { input_json: string; comment: string } | null`과 `setAiComment`. 데이터 교체·초기화 시 `null`로. 테스트 추가.
5. **`src/components/AiComment.tsx`** — `ReportView`의 ① 3줄 요약과 ② 결정할 일 사이에 넣는다.
   - 현재 입력 `inputJson = JSON.stringify(toAiInput(report))`.
   - `aiComment?.input_json === inputJson`이면 코멘트와 "AI 생성 · 수치는 위 표 기준"을 보여 준다. 코멘트는 텍스트로만(줄바꿈은 `whitespace-pre-line`).
   - `aiComment`가 있지만 입력이 다르면 "데이터가 바뀌었습니다. 다시 생성하세요".
   - [AI 코멘트 생성] → `fetch('/api/report/summary', { method: 'POST', body: inputJson })` → 로딩 "코멘트를 만드는 중…" → 성공 시 `setAiComment({ input_json: inputJson, comment })` / 실패 시 "AI 코멘트를 만들지 못했습니다"와 [다시 시도].
   - 버튼 옆 고지: "집계 수치만 Google Gemini로 전송됩니다".
   - 테스트: `fetch` mock으로 성공·실패·재시도, 입력이 바뀌면 숨김 문구.
6. **내보내기 연결** — `ReportExport`와 Markdown 영역이 현재 입력과 일치하는 코멘트가 있을 때만 `toMarkdown(report, comment)`, `toWorkbook(report, comment)`에 넘긴다.

## Acceptance Criteria

```bash
npm run lint
npm run build
npm run test
grep -rn "NEXT_PUBLIC_" src && echo "FAIL: NEXT_PUBLIC_ 사용" || echo "env ok"
```

## 검증 절차

1. 위 AC 커맨드를 실행한다. `GEMINI_API_KEY` 없이 build·test가 통과해야 한다. 마지막 줄은 `env ok`여야 한다. `npm run dev`처럼 끝나지 않는 명령은 실행하지 않는다.
2. `src/services/gemini.ts`를 import하는 파일이 `src/app/api/` 밖에 없는지 확인한다(`grep -rn "services/gemini" src`).
3. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가?
   - ADR 기술 스택을 벗어나지 않았는가?
   - CLAUDE.md CRITICAL 규칙을 위반하지 않았는가? (`server-only`, `NEXT_PUBLIC_` 금지, AI 입력은 집계 수치·SKU 코드만, AI 출력은 텍스트로만)
4. 결과에 따라 `phases/0-mvp/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"` (확인한 기본 모델 ID 포함)
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `.env`, `.env.local`을 만들거나 실제 API 키로 호출하지 마라. 이유: 키는 사용자가 하네스 실행 후 직접 넣고, execute.py는 `git add -A`로 커밋한다. 테스트는 mock으로만 한다.
- 상품명·원본 행·파일 내용을 AI로 보내지 마라. 이유: CLAUDE.md CRITICAL(집계 수치와 SKU 코드만).
- AI 응답을 `dangerouslySetInnerHTML`이나 Markdown 렌더러로 그리지 마라. 이유: XSS. 텍스트로만 렌더링한다.
- 호출 제한, Origin 검사, 응답 캐시, AI 출력 숫자 검증, 동의 창을 만들지 마라. 이유: 2차 범위다(ADR-008). 고지 문구로 대신한다.
- 다른 AI SDK(Anthropic, OpenAI 등)를 추가하지 마라. 이유: ADR-007.
- 기존 테스트를 깨뜨리지 마라
