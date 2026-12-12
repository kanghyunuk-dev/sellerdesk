# Step 1: gemini-service

Gemini를 부르는 서버 전용 래퍼 `src/services/gemini.ts`를 만든다. 키 이름을 적어 두는 `.env.example`도 만든다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`: 외부 AI 호출, `server-only`, API 키 규칙.
- `/docs/ARCHITECTURE.md`의 다음 부분:
  - "패턴" 표: services 규칙과 환경변수 규칙.
  - "모듈 경계"의 services/gemini.
  - "테스트" 표의 라우트·services.
- `/docs/ADR.md`의 ADR-007
- `/docs/DATA_SPEC.md`의 "AI 코멘트 (5순위)" > "AI에게 주는 지시"
- `/src/types/index.ts`의 `AiInput`: step 0에서 `change`가 추가됐다.
- `/src/lib/report/` 안의 `toAiInput`: step 0에서 만들었다. 테스트 fixture에 쓴다.
- `@google/genai` 사용법:
  - `node_modules/@google/genai/README.md`: `GoogleGenAI`, `models.generateContent`.
  - `node_modules/@google/genai/dist/genai.d.ts`: `GenerateContentParameters`, `GenerateContentConfig`의 `systemInstruction`·`abortSignal`·`httpOptions.timeout`, 응답의 `text`.

## 작업

### 1. `src/services/gemini.ts`

- 파일의 첫 줄은 `import 'server-only';`이다.
- 다음 함수를 내보낸다.
  ```ts
  export async function summarize(
    input: AiInput,
    opts: { apiKey: string; model: string; timeoutMs: number },
  ): Promise<string>
  ```
- 호출할 때 지킬 것:
  - `new GoogleGenAI({ apiKey: opts.apiKey })`로 만들고 `models.generateContent`를 한 번 부른다.
  - `model`은 `opts.model`이다.
  - `contents`는 `JSON.stringify(input)` 하나다.
  - `config.systemInstruction`에는 아래 "시스템 지시"를 넣는다.
  - 시간 제한은 `opts.timeoutMs`다. `config.abortSignal`과 `httpOptions.timeout`을 함께 걸어 그 시간을 넘기면 요청이 끊기게 한다.
- 결과 처리:
  - 응답의 `text`를 돌려준다.
  - `text`가 없거나 공백뿐이면 `Error`를 던진다.
  - SDK가 던진 오류는 그대로 다시 던진다(라우트가 502로 바꾼다).
- 키, 입력, 응답을 로그에 쓰지 마라.
- 시스템 지시 문자열은 같은 파일의 상수로 둔다(예: `SYSTEM_INSTRUCTION`). 테스트에서 확인할 수 있게 export해도 된다.
- 시스템 지시는 DATA_SPEC "AI에게 주는 지시"의 내용을 한국어로 모두 담는다. 다음 네 가지가 빠지면 안 된다.
  - 역할.
  - 입력 단위 설명. 특히 `change`의 값은 이름에 `_krw`가 있어도 전주 대비 비율이라는 것.
  - 쓸 것: 한국어 평문 3~5문장, 이번 주에 먼저 할 일과 이유, SKU는 코드로.
  - 쓰지 말 것:
    - 숫자를 다시 쓰거나 새로 계산하지 않는다(SKU 코드 안의 숫자는 예외).
    - 증감은 말로 쓴다.
    - 입력에 없는 SKU나 사실을 만들지 않는다.
    - 마크다운, 인사말, 맺음말을 쓰지 않는다.
- `temperature`, `maxOutputTokens` 같은 생성 설정은 넣지 마라. 이유: 모델마다 기본값이 다르고, 출력 토큰 상한은 생각 토큰과 합쳐져 글이 잘릴 수 있다.

### 2. 테스트 `src/services/gemini.test.ts` (먼저 쓴다, node 환경)

- 맨 위에서 `vi.mock('server-only', () => ({}))`를 한다.
- `vi.mock('@google/genai', ...)`로 `GoogleGenAI`를 mock한다. 생성자 인자와 `models.generateContent` 호출 인자를 기록한다. 실제 네트워크는 부르지 않는다.
- 확인할 것:
  - 생성자에 `apiKey`가 전달된다.
  - `generateContent`에 `model`이 전달되고, `contents`가 `JSON.stringify(input)`와 같다. `input`은 샘플 리포트의 `toAiInput`이다.
  - `config.systemInstruction`에 핵심 규칙 문구가 들어 있다(예: "3~5문장", 숫자를 다시 쓰지 않는다는 문장, 마크다운 금지).
  - `config.abortSignal`이 `AbortSignal`이다.
  - 시간 제한 값(`opts.timeoutMs`)이 `httpOptions.timeout`으로 전달된다.
  - 응답 `text`를 그대로 돌려준다.
  - `text`가 `undefined`이거나 공백뿐이면 reject한다.
  - `generateContent`가 reject하면 reject한다.

### 3. `.env.example` (저장소 루트)

두 줄만 둔다. 값은 비운다.
```
GEMINI_API_KEY=
GEMINI_MODEL=
```
`.gitignore`에 이미 `!.env.example`이 있으니 커밋된다. `.env`, `.env.local` 같은 다른 `.env*` 파일은 만들거나 읽지 마라.

## Acceptance Criteria

```bash
npm run lint    # ESLint 에러 없음
npm run build   # 컴파일 에러 없음 (키 없이 통과해야 한다)
npm run test    # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/services/gemini.ts` 하나)
   - ADR 기술 스택을 벗어나지 않았는가? (`@google/genai`, `server-only`만 쓴다)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`server-only`로 시작, `NEXT_PUBLIC_` 없음, `.env.example` 말고 `.env*` 없음)
3. 결과에 따라 `phases/13-ai-comment/index.json`의 step 1을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 실제 Gemini API를 부르지 마라(테스트와 확인 모두). 이유: 이 세션에는 키가 없고, CI도 키 없이 통과해야 한다.
- `process.env`를 이 파일에서 읽지 마라. 이유: 환경변수는 라우트가 요청 시점에 읽어 `opts`로 넘긴다(다음 step).
- 라우트(`src/app/api/`)와 화면 코드는 만들지 마라. 이유: 다음 step들의 범위다.
- 새 패키지를 설치하지 마라.
- 기존 테스트를 지우거나 약하게 만들지 마라.
