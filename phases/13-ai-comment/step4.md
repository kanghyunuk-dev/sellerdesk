# Step 4: comment-card

주간 리포트에 AI 코멘트 카드를 더한다. 만든 코멘트는 엑셀과 메신저용 글에도 넣는다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DESIGN.md`의 다음 절:
  - "AI 코멘트 카드 (5순위)": 위치, 버튼 줄, 상태별 모양.
  - "버튼": Secondary와 Disabled 클래스.
- `/docs/UX_GUIDE.md`의 상태별 문구 표(AI 코멘트 생성 행)와 버튼 이름 규칙
- `/docs/PRD.md`의 F6
- `/docs/ARCHITECTURE.md`의 "데이터 흐름", "상태 관리", "오류 처리"의 AI 행
- `/docs/BROWSER_TESTING.md`의 S12
- `/src/components/DataProvider.tsx`: step 3에서 더한 `aiComment`, `setAiComment(comment, report)`.
- `/src/lib/report/`의 `toAiInput`: step 0.
- `/src/app/report/page.tsx`와 `page.test.tsx`
- `/src/components/ExcelDownloadButton.tsx`와 테스트
- `/src/components/MessengerText.tsx`: 상태 표시와 리포트가 바뀔 때 초기화하는 방식을 참고한다.
- `/src/components/Card.tsx`

## 작업

### 1. `src/components/AiCommentCard.tsx` (새 파일, 테스트 먼저)

```tsx
export function AiCommentCard({ report }: { report: WeeklyReport }): JSX.Element
```

- `'use client'` 컴포넌트다. `useData()`의 `aiComment`, `setAiComment`를 쓴다.
- 지역 상태는 `idle | loading | error` 하나다.

버튼을 누르면:
1. 상태를 `loading`으로 바꾼다.
2. `fetch('/api/report/comment', ...)`로 요청한다.
   - `method: 'POST'`, `headers: { 'Content-Type': 'application/json' }`.
   - `body: JSON.stringify(toAiInput(report))`.
   - `signal: AbortSignal.timeout(20_000)`.
3. 응답이 200이고 본문의 `comment`가 공백만이 아닌 문자열이면, 요청을 보낼 때의 `report`로 `setAiComment(comment, report)`를 부르고 상태를 `idle`로 바꾼다.
4. 그 밖의 경우는 모두 `error`다: 200이 아닌 응답, `comment`가 없거나 잘못된 본문, 네트워크 오류, 시간 초과. 이전 코멘트는 지우지 않는다.

화면 (DESIGN "AI 코멘트 카드"):
- 버튼 줄(`flex flex-wrap items-center gap-x-3 gap-y-1`):
  - Secondary 버튼. 이름은 기본 "AI 코멘트 생성", `loading`이면 비활성에 "만드는 중…"과 `aria-busy="true"`, `error`면 "다시 시도"다.
  - `error`면 버튼 다음에 빨간 문구 "AI 코멘트를 만들지 못했습니다"(`text-sm text-red-700`, `role="alert"`)를 둔다.
  - 고지 "집계 수치만 Google Gemini로 전송됩니다"(`text-xs text-neutral-500`)는 늘 있다.
- `aiComment`가 있으면 버튼 줄 아래(`mt-3`)에 코멘트를 둔다(`text-sm leading-relaxed text-neutral-700 whitespace-pre-line`). 그 아래에 "AI 생성 · 수치는 위 표 기준"(`mt-2 text-xs text-neutral-500`).
- 코멘트와 모든 문구는 텍스트로만 그린다(`dangerouslySetInnerHTML` 금지).

`report` prop이 바뀌면(데이터·설정 변경) 지역 상태를 `idle`로 되돌린다. `MessengerText`처럼 렌더링 중 이전 값과 비교하는 방식이면 된다.
- 그 전에 보낸 요청의 응답이 나중에 오면, 지역 상태(`idle`·`error`)를 바꾸지 마라. 지금의 `report`가 요청 때와 다른지 ref로 비교하면 된다.
- 이 경우 `setAiComment`는 불러도 옛 `report`에 붙으므로 화면에 나오지 않는다(step 3).

테스트에도 넣는다: 요청 중에 `report`가 바뀌고 나서 응답이 오면, 버튼은 "AI 코멘트 생성"이고 코멘트와 alert가 없다.

테스트 `AiCommentCard.test.tsx`:
- 맨 위에 `// @vitest-environment jsdom`을 적는다.
- `fetch`는 `vi.stubGlobal`로 mock한다. `DataProvider`는 실제 것으로 감싸고, 기존 테스트처럼 `@/lib/store`를 mock한다(샘플 모드).
- 확인할 것:
  - 처음: [AI 코멘트 생성]과 고지가 있고, 코멘트와 "AI 생성 · 수치는 위 표 기준"은 없다.
  - 누르면: 버튼이 비활성 "만드는 중…"이고 `aria-busy="true"`다.
  - 요청: `/api/report/comment`에 POST로 가고, 본문이 `JSON.stringify(toAiInput(report))`와 같으며, 샘플 상품명(예: `코팅 시트`)이 없다.
  - 200 `{ comment: '첫 줄\n둘째 줄' }`: 코멘트(두 줄)와 안내 문구가 보이고, 버튼은 다시 "AI 코멘트 생성"이다.
  - 502: "AI 코멘트를 만들지 못했습니다"(alert)와 [다시 시도]가 보인다. [다시 시도] 뒤 200이면 alert가 사라지고 코멘트가 보인다.
  - `fetch` reject: error 상태가 된다.
  - 코멘트가 있는 상태에서 다시 눌러 실패: 이전 코멘트가 그대로 있다.

### 2. 주간 리포트 화면 (`src/app/report/page.tsx`)

- `④ SKU 상세` 카드 다음, `메신저용 글` 카드 앞에 `<Card title="AI 코멘트"><AiCommentCard report={report} /></Card>`를 둔다.
- `useData()`의 `aiComment`를 두 곳에 넘긴다.
  - 메신저용 글: `toMarkdown(report, warnings, aiComment ?? undefined)`.
  - 엑셀: `ExcelDownloadButton`에 `comment` prop을 더해, `toWorkbook(report, warnings, comment)`로 넘긴다.
- `page.test.tsx`:
  - 카드 제목 순서가 `['결론', '① 3줄 요약', '② 결정할 일', '③ KPI (전주 대비)', '④ SKU 상세', 'AI 코멘트', '메신저용 글']`이다.
  - 코멘트가 없으면 메신저용 글에 `[AI 코멘트` 절이 없다.
  - 코멘트를 만든 뒤(fetch mock 200)에는 메신저용 글에 `[AI 코멘트 (AI 생성 · 수치는 위 목록 기준)]` 절과 그 글이 있다.
- `ExcelDownloadButton` 테스트: `comment`를 넘기면 `toWorkbook`이 세 번째 인자로 받는다. 없으면 `undefined`다.

## Acceptance Criteria

```bash
npm run lint    # ESLint 에러 없음
npm run build   # 컴파일 에러 없음
npm run test    # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (컴포넌트는 `src/components/`)
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (AI 출력은 텍스트로만, 컴포넌트에서 `@/services/gemini` import 금지, 화면 수치는 lib 결과에서)
3. 결과에 따라 `phases/13-ai-comment/index.json`의 step 4를 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 컴포넌트에서 Gemini를 직접 부르거나 `@/services/gemini`를 import하지 마라. 이유: 키가 브라우저에 노출된다. 요청은 `/api/report/comment`로만 한다.
- AI 코멘트로 화면의 수치(결론, 3줄 요약, 표)를 바꾸지 마라. 이유: 수치는 lib 계산 결과가 기준이다.
- 이 카드에 Primary 버튼을 쓰지 마라. 이유: 리포트 화면의 Primary는 [엑셀 다운로드] 하나다(UX_GUIDE).
- "Powered by AI" 같은 배지, 보라색, 그라데이션을 쓰지 마라. 이유: DESIGN 안티패턴.
- 실제 API를 부르는 테스트를 쓰지 마라.
- 기존 테스트를 지우거나 약하게 만들지 마라.
