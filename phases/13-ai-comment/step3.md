# Step 3: provider-comment

`DataProvider`에 AI 코멘트 상태를 더한다. 코멘트는 그것을 만든 리포트에만 붙는다. 데이터나 설정이 바뀌어 리포트가 다시 계산되면 보이지 않는다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/ARCHITECTURE.md`의 다음 부분:
  - "모듈 경계"의 components/DataProvider: `aiComment`·`setAiComment`는 5순위에 더한다고 적혀 있다.
  - "상태 관리": 데이터·설정이 바뀌면 코멘트를 지우고, 늦게 온 응답은 버린다.
- `/docs/PRD.md`의 F6
- `/src/components/DataProvider.tsx`와 `DataProvider.test.tsx`: `upload`, `updateSettings`, `reset`, `model` 계산.
- `/src/types/index.ts`의 `WeeklyReport`, `DashboardModel`

## 작업

### 1. `DataContextValue`에 두 가지를 더한다

```ts
aiComment: string | null;
setAiComment: (comment: string | null, report: WeeklyReport) => void;
```

동작:
- `setAiComment(comment, report)`는 코멘트를 그 `report` 객체와 함께 기억한다.
- `aiComment`는 기억한 `report`가 지금 `model?.report`와 같은 객체(`===`)일 때만 그 코멘트이고, 아니면 `null`이다.
- 그래서 두 가지가 저절로 지켜진다.
  - 데이터나 설정이 바뀌어 `model`을 다시 계산하면 코멘트가 사라진다.
  - 요청을 보낸 뒤 데이터가 바뀌고 나서 온 응답(옛 `report`로 부른 `setAiComment`)은 보이지 않는다.
- `setAiComment(null, report)`는 코멘트를 지운다.
- 코멘트는 저장(`lib/store`)하지 않는다. 새로고침하면 사라진다.
- 만드는 중·실패 같은 상태는 여기 두지 않는다. 그 상태는 다음 step의 카드 컴포넌트 안에 둔다.
- `useMemo`로 만드는 context 값의 의존성 배열에 새 값을 빠짐없이 넣는다.

### 2. 테스트 (`DataProvider.test.tsx`에 추가, 먼저 쓴다)

기존 mock(`@/lib/store`)과 렌더링 방식을 그대로 쓴다.
- 처음에는 `aiComment`가 `null`이다.
- 지금의 `model.report`로 `setAiComment('코멘트', report)`를 부르면 `aiComment`가 `'코멘트'`다.
- 그 뒤 다음 중 하나를 하면 `aiComment`가 `null`이 된다.
  - `updateSettings`로 유효한 설정(예: 환율 1,500)을 넣는다.
  - `upload`로 파일 하나를 반영한다.
  - `reset()`을 한다.
- 설정을 바꾸기 전에 잡아 둔 옛 `report`로, 바꾼 뒤에 `setAiComment`를 부르면 `aiComment`는 `null`이다(늦게 온 응답).
- `setAiComment(null, report)`로 지울 수 있다.

## Acceptance Criteria

```bash
npm run lint    # ESLint 에러 없음
npm run build   # 컴파일 에러 없음
npm run test    # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (React 상태는 `DataProvider` 하나)
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가?
3. 결과에 따라 `phases/13-ai-comment/index.json`의 step 3을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 저장 레코드 모양(`{ v: 1, dataset, settings }`)을 바꾸거나 코멘트를 저장하지 마라. 이유: 저장 데이터 구조 변경은 이번 범위가 아니고, 코멘트는 다시 만들면 된다.
- `DataProvider`에서 fetch하거나 `@/services/gemini`를 import하지 마라. 이유: 요청은 다음 step의 카드가 한다. services는 서버 전용이다.
- 화면 컴포넌트와 페이지는 고치지 마라. 이유: 다음 step의 범위다.
- 기존 테스트를 지우거나 약하게 만들지 마라.
