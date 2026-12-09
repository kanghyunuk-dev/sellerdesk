# Step 1: messenger-card

주간 리포트 맨 아래에 "메신저용 글" 카드(읽기 전용 글상자와 [복사])를 붙인다. 글은 step 0의 `toMarkdown`으로 만든다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/PRD.md`의 F7과 "화면"의 `/report` 행
- `/docs/UX_GUIDE.md`의 "피드백" 표("메신저용 글 복사" 행)와 그 아래 `role` 규칙
- `/docs/DESIGN.md`의 "버튼"(Secondary), "입력 필드"의 메신저용 글 줄
- `/docs/BROWSER_TESTING.md`의 S13
- 이전 step에서 만든 `/src/lib/report/markdown.ts`
- `/src/components/ExcelDownloadButton.tsx`와 테스트 (버튼 상태와 실패 문구 예)
- `/src/components/Card.tsx`
- `/src/app/report/page.tsx`와 테스트

## 작업

테스트를 먼저 쓴 뒤 구현한다.

### 1. `MessengerText` (`src/components/MessengerText.tsx`)

```tsx
export function MessengerText({ text }: { text: string }): JSX.Element
```

- 읽기 전용 `<textarea readOnly value={text} rows={14} aria-label="메신저용 글">`. 클래스는 DESIGN의 메신저용 글 줄(`w-full rounded-md border border-neutral-300 bg-neutral-50 p-3 font-mono text-sm`).
- 그 아래 줄에 `type="button"` [복사] 버튼(DESIGN Secondary). 누르면 `navigator.clipboard.writeText(text)`.
  - 성공: 버튼 글자를 2초 동안 "복사했습니다"로 바꾼 뒤 "복사"로 되돌린다. 2초 안에 다시 누르면 그때부터 다시 2초다. 실패 문구가 있었으면 지운다.
  - 실패(`navigator.clipboard`나 `writeText`가 없거나, `writeText`가 거부되거나 예외): 버튼 오른쪽에 `<p role="alert" className="text-sm text-red-700">복사하지 못했습니다. 글을 직접 선택해 복사해 주세요.</p>`. 버튼 글자는 "복사" 그대로다.
- 언마운트할 때 남은 타이머를 정리한다.
- 글은 텍스트로만 렌더링한다(상품명·SKU 같은 사용자 값이 들어 있다).

### 2. 주간 리포트 (`src/app/report/page.tsx`)

- 리포트가 있을 때만 "④ SKU 상세" 카드 아래에 `<Card title="메신저용 글"><MessengerText text={toMarkdown(report, warnings)} /></Card>`를 둔다. 코멘트 인자는 넘기지 않는다(AI 코멘트는 5순위에서 연결한다).
- 리포트가 없으면(빈 상태) 카드를 그리지 않는다.

### 테스트

- `src/components/MessengerText.test.tsx` (파일 맨 위 `// @vitest-environment jsdom`):
  - 글상자가 읽기 전용이고 값이 `text`와 같다. 접근 가능한 이름이 "메신저용 글"이다.
  - `navigator.clipboard.writeText`를 성공하는 mock으로 바꾸고 [복사] → `writeText`가 `text`로 불리고 버튼이 "복사했습니다". 2초 뒤 "복사".
  - 거부하는 mock → `role="alert"`에 실패 문구, 버튼은 "복사".
  - `navigator.clipboard`가 없을 때 → 같은 실패 문구.
  - 실패 뒤 성공하면 실패 문구가 사라진다.
- `src/app/report/page.test.tsx`: 샘플에서 "④ SKU 상세" 다음에 "메신저용 글" 카드가 있고 글상자의 첫 줄이 `report.headline`이다. 리포트가 없으면 "메신저용 글"이 없다.
- 주의: `@testing-library/user-event`의 `userEvent.setup()`은 자체 클립보드를 `navigator`에 붙여 mock을 덮어쓸 수 있다. 클립보드 테스트는 `fireEvent`와 `navigator.clipboard`를 `Object.defineProperty(navigator, 'clipboard', { value, configurable: true })`로 바꾸는 방식으로 쓰고, 테스트마다 원래대로 돌린다. 2초 확인은 `vi.useFakeTimers()`와 `act(() => vi.advanceTimersByTime(2000))`처럼 쓴다.

## Acceptance Criteria

```bash
npm run lint    # ESLint 에러 없음
npm run build   # 컴파일 에러 없음
npm run test    # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/components/`)
   - ADR 기술 스택을 벗어나지 않았는가? (새 의존성 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`dangerouslySetInnerHTML` 금지, 사용자 값은 텍스트로만)
3. 결과에 따라 `phases/11-messenger-import/index.json`의 step 1을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `document.execCommand('copy')` 같은 다른 복사 방법을 더하지 마라. 이유: 문서는 실패하면 직접 선택해 복사하라고 안내한다. 방법을 늘리면 확인할 경로가 늘어난다.
- 글을 화면에서 다시 만들거나 고치지 마라. `toMarkdown`의 결과를 그대로 보여 준다. 이유: 형식은 `lib`가 정한다.
- AI 코멘트 상태(`aiComment`)를 `DataProvider`에 더하지 마라. 이유: 5순위 범위다.
- 기존 테스트를 깨뜨리지 마라.
