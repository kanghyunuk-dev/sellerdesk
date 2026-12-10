# Step 0: ai-input

AI 코멘트에 쓸 순수 함수 두 개를 `lib/report`에 만든다.
- `toAiInput`: 리포트를 서버로 보낼 집계 수치로 바꾼다.
- `cleanComment`: AI 응답에서 기호와 빈 줄을 지운다.

메신저용 글과 엑셀도 `cleanComment`를 거친 코멘트를 쓰게 한다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/ARCHITECTURE.md`의 다음 부분:
  - "타입"의 `AiInput`: `change`가 추가됐다.
  - "모듈 경계"의 lib/report: `toAiInput`, `cleanComment`.
- `/docs/DATA_SPEC.md`의 다음 절:
  - "AI 코멘트 (5순위)" 전체: AI 입력, 응답 정리, 보여 주는 곳.
  - "메신저용 글"의 `[AI 코멘트 …]` 절.
- `/src/types/index.ts`의 `AiInput`, `WeeklyReport`, `KpiChange`
- `/src/lib/report/markdown.ts`와 `markdown.test.ts`: `toMarkdown`의 `comment` 처리가 지금은 `trim`뿐이다.
- `/src/lib/report/workbook.ts`와 `workbook.test.ts`: 요약 시트의 `AI 코멘트 (AI 생성 · 수치는 표 기준)` 행.
- `/src/lib/sample/` (`generateSample`)와 `/src/lib/metrics/dashboard.ts`(`computeDashboard`): 테스트 fixture에 샘플 리포트를 쓴다.

## 작업

### 1. 타입 (`src/types/index.ts`)

`AiInput`에 `change: KpiChange | null`을 `previous` 다음에 더한다. 다른 필드는 그대로 둔다.

### 2. `toAiInput(report: WeeklyReport): AiInput`

`src/lib/report/` 안에 새 파일을 만든다(예: `ai.ts`와 `ai.test.ts`). 규칙은 DATA_SPEC "AI 입력"을 따른다.
- `week`, `current`, `previous`, `change`는 `report`의 값을 그대로 쓴다.
- `reorder`: `report.reorder` 순서로 앞 10개. 각 행은 `{ sku, days_of_cover, lead_time_days, suggested_qty }`.
- `ad_loss`: `report.ad_loss` 순서로 앞 10개. 각 행은 `{ sku, acos, break_even_acos, ad_spend_usd }`.
- `overdue`: `report.overdue` 순서로 앞 10개. 각 행은 `{ sku, shortfall_qty, days_overdue }`.
- 결과 객체에는 위 키만 둔다. 상품명(`name`)과 그 밖의 필드를 넣지 마라. 이유: 서버로 가는 사용자 값은 SKU 코드뿐이어야 한다(AGENTS.md CRITICAL).

테스트를 먼저 쓴다.
- 샘플 리포트(`computeDashboard(generateSample(), DEFAULT_SETTINGS).report`)로 만든 입력의 키가 정확히 위 목록과 같다.
- `JSON.stringify` 결과에 샘플 상품명(예: `코팅 시트`)이 없다.
- 목록이 11개 이상인 리포트에서 앞 10개만 순서대로 남는다.
- `previous`와 `change`가 `null`인 리포트는 `null`을 그대로 둔다.

### 3. `cleanComment(text: string): string`

같은 파일에 둔다. DATA_SPEC "응답 정리"를 순서대로 따른다.
1. 줄 구분 문자를 LF로 바꾼다: CRLF, CR, LF, U+0085, U+2028, U+2029, `\v`, `\f`.
2. 줄마다 다음을 한다.
   - 앞뒤 공백을 지운다.
   - 맨 앞의 `#` 여러 개와 그 뒤 공백을 지운다.
   - 맨 앞의 `* `와 `• `는 `- `로 바꾼다.
   - 줄 안의 `**`, `__`, `` ` ``를 지운다.
3. 빈 줄을 모두 뺀다. 남은 줄은 LF로 잇는다.
4. 결과가 비면 `''`를 돌려준다. 예외는 던지지 않는다.

테스트를 먼저 쓴다.
- DATA_SPEC의 예: `'## 요약\n\n**OF-LAM20**을 먼저 발주하세요.\n\n* AR-PST48 광고 축소'` → `'요약\nOF-LAM20을 먼저 발주하세요.\n- AR-PST48 광고 축소'`
- 각 줄 구분 문자(위 8가지)가 LF 하나로 바뀐다.
- 공백만 있는 글은 `''`가 된다.
- 기호가 없는 평문은 그대로다.
- `- `로 시작하는 줄은 그대로다.

### 4. 메신저용 글과 엑셀 (`markdown.ts`, `workbook.ts`)

- `toMarkdown`은 `comment`를 지금처럼 `trim`만 하지 않고 `cleanComment`로 정리한다. 정리한 글이 비면 `[AI 코멘트 …]` 절을 뺀다. 절 제목과 위치는 그대로 둔다(`[KPI (전주 대비)]` 다음, `[확인이 필요한 데이터]` 앞).
- `toWorkbook`도 `comment`를 `cleanComment`로 정리한다. 비면 AI 코멘트 행을 넣지 않는다.
- 테스트를 먼저 고친다.
  - 기호와 빈 줄이 든 코멘트가 메신저용 글에서 정리된 줄로 들어간다.
  - 그 결과 글 전체에 `**`와 `#`가 없고, 절 사이에만 빈 줄이 있다.
  - 공백만 있는 코멘트는 절이 없다(기존 테스트 유지).
  - 엑셀 요약 시트에도 정리된 글이 들어간다.

## Acceptance Criteria

```bash
npm run lint    # ESLint 에러 없음
npm run build   # 컴파일 에러 없음
npm run test    # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (새 파일은 `src/lib/report/` 안)
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib/**`에서 react·next import 금지, AI 입력에 상품명 없음)
3. 결과에 따라 `phases/13-ai-comment/index.json`의 step 0을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `src/services/`, `src/app/api/`, 컴포넌트, `DataProvider`는 만들거나 고치지 마라. 이유: 다음 step들의 범위다.
- `toAiInput`에 `name`이나 경고 문장을 넣지 마라. 이유: 서버로는 집계 수치와 SKU 코드만 보낸다.
- `cleanComment`가 숫자나 문장 내용을 고치게 하지 마라. 이유: 기호와 빈 줄만 정리하는 함수다.
- 기존 테스트를 지우거나 약하게 만들지 마라.
