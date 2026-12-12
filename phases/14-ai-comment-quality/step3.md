# Step 3: route-prompt

Gemini 시스템 지시를 원인 해석과 우선순위를 쓰는 지시로 바꾸고, 라우트가 입력에 없는 숫자가 든 코멘트를 실패로 처리하게 한다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/ARCHITECTURE.md`의 "모듈 경계" services/gemini와 route(502 조건, 로그 규칙)
- `/docs/DATA_SPEC.md`의 "AI 코멘트 (5순위)" > "AI에게 주는 지시", "숫자 확인"
- `/src/services/gemini.ts`와 `gemini.test.ts`
- `/src/app/api/report/comment/route.ts`와 `route.test.ts`
- `/src/lib/report/ai.ts`의 `findUnknownNumbers`

## 작업

### 1. 시스템 지시 (`src/services/gemini.ts`)

`SYSTEM_INSTRUCTION`을 아래 글로 바꾼다(줄바꿈 포함 그대로). 호출 방식(`contents: JSON.stringify(input)`, 시간 제한, 빈 응답 예외)은 그대로 둔다.

```
아마존 미국·쿠팡 로켓배송 셀러 운영팀의 주간 리포트에 붙는 AI 코멘트를 쓴다.
리포트 화면에는 이미 KPI 표, 3줄 요약, 결정할 일 목록(발주·광고 축소·쿠팡 미납)이 있다. 그 목록을 다시 나열하지 말고, 화면만으로는 보이지 않는 해석과 우선순위를 쓴다.

입력은 JSON이고 값은 모두 화면에 보이는 그대로의 글이다. "—"는 계산할 수 없는 값이다.
kpis는 이번 주·전주·증감, trend는 최근 주별 매출·순이익(오래된 주부터), movers는 전주보다 순이익이 많이 바뀐 SKU다.
reorder, ad_loss, overdue는 결정할 일이다(발주가 필요한 품절·품절 위험, 광고 손실, 쿠팡 미납).

쓸 내용:
첫 문단 2~3문장으로 이번 주 실적이 왜 이렇게 나왔는지 해석한다. 채널별 매출, movers, trend를 이어서 어느 채널과 어느 SKU가 변화를 만들었는지 밝힌다.
이어서 "1. ", "2. ", "3. "으로 시작하는 줄 2~3개에 이번 주에 먼저 할 일을 급한 순서대로 쓴다. 각 줄에는 무엇을 할지와 그 이유를 근거 값과 함께 한두 문장으로 쓰고, 왜 그 순서인지(품절까지 남은 날과 리드타임, 손실 규모 등)가 드러나게 한다. 할 일이 없으면 번호 줄을 쓰지 않는다.

규칙:
- 숫자는 입력에 있는 글을 글자 그대로 옮겨 쓴다(쉼표, 단위, %p, $, "증가"·"감소" 포함). 값끼리 더하거나 빼거나 비율을 새로 계산하지 않고, 반올림하거나 단위를 바꾸지 않는다. 입력에 없는 숫자(개수를 센 수 포함)는 쓰지 않는다.
- SKU는 코드로만 부른다. 입력에 없는 SKU나 사실(계절, 시장, 경쟁사, 고객 반응 등)을 추측해 쓰지 않는다.
- 제목, 굵게, 글머리표 같은 마크다운과 인사말, 맺음말을 쓰지 않는다. 번호 줄의 "1. "만 쓴다.
- 전체 8줄 이하로 쓴다.
```

테스트(`gemini.test.ts`): 시스템 지시가 위 글과 같은지 확인하는 테스트로 바꾼다. 옛 지시의 문구(예: "숫자를 다시 쓰거나")를 확인하던 기대값은 새 글로 바꾼다.

### 2. 숫자 확인 (`route.ts`)

`cleanComment` 결과가 빈 글이 아니면 `findUnknownNumbers(comment, input.data)`를 부른다.
- 결과가 비어 있지 않으면 502 `{ error: 'ai_unavailable' }`. 로그는 `console.error('[ai-comment]', 'unknown_number', ...숫자 앞 10개)` 한 줄이다. 코멘트 전문, 입력, 키는 로그에 쓰지 않는다.
- 비어 있으면 지금처럼 200 `{ comment }`.
- `aiUnavailable`의 원인 종류에 `'unknown_number'`를 더한다. 다른 원인의 로그 형식은 그대로 둔다.

테스트를 먼저 쓴다(`route.test.ts`, `summarize`는 mock).
- 입력에 있는 값만 쓴 코멘트(해석 한 문단 + `1. ` 줄)는 200이고 응답 `comment`는 `cleanComment` 결과다.
- 입력에 없는 숫자(`25%`)가 든 코멘트는 502이고 로그는 `('[ai-comment]', 'unknown_number', '25')`다. 로그 인자를 이어 붙인 글에 코멘트 전문과 키가 없다.
- 입력에 없는 숫자가 11개 이상이면 로그에는 앞 10개만 있다.
- 줄 맨 앞 번호와 SKU 코드 안의 숫자만 있는 코멘트는 200이다.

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
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/services/`는 `import 'server-only'`로 시작, 환경변수는 요청 시점에 읽음, 키 없이 build·test 통과, 실제 Gemini를 테스트에서 부르지 않음)
3. 결과에 따라 `phases/14-ai-comment-quality/index.json`의 step 3을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 실제 Gemini API를 부르지 마라. `.env.example` 말고 `.env*` 파일을 만들거나 읽지 마라. 이유: 키는 사용자만 가지고 있고, 테스트는 키 없이 통과해야 한다.
- 모델 이름이나 시간 제한(15초), `maxDuration`, 16KB 제한, 입력 스키마를 바꾸지 마라.
- 숫자가 맞지 않는 코멘트를 고쳐서 돌려주지 마라(숫자를 지우거나 바꾸는 것 포함). 이유: 실패로 처리하고 사용자가 [다시 시도]한다.
- 컴포넌트와 `lib/report`의 함수 동작은 고치지 마라.
- 기존 테스트를 지우거나 약하게 만들지 마라.
