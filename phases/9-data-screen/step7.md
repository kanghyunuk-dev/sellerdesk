# Step 7: error-recovery

예상하지 못한 오류 화면에 [저장 데이터 지우기]를 더하고, root layout(`DataProvider`·`AppShell`)에서 난 오류를 잡는 `app/global-error.tsx`를 만든다. 지금 `app/error.tsx`는 root layout 안의 오류를 잡지 못해, 저장 데이터 때문에 계산이 실패하면 복구할 방법이 없다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/ARCHITECTURE.md`의 "디렉토리 구조", "오류 처리" 절
- `/docs/PRD.md`의 "상태별 화면"(예상 못 한 오류) 절
- `/docs/DESIGN.md`의 "버튼"(Secondary), "카드", "타이포그래피" 절
- `node_modules/next/dist/docs/app/api-reference/file-conventions/error.md` (Next 16.5: `error.js`와 `global-error.js`의 props. `global-error`는 `<html>`·`<body>`를 직접 그리고 전역 스타일을 직접 불러와야 한다. `retry`는 16.3부터 안정)
- `node_modules/next/dist/docs/app/getting-started/error-handling.md`
- `/src/app/error.tsx`, `/src/app/error.test.tsx`
- `/src/app/layout.tsx` (글꼴 링크와 `globals.css`)
- `/src/lib/store.ts` (`clear`)

## 작업

테스트를 먼저 쓴 뒤 구현한다.

### 1. 공통 오류 안내 (`src/components/ErrorRecovery.tsx`)

```tsx
export function ErrorRecovery({ error, onRetry }: { error: unknown; onRetry: () => void }): JSX.Element
```

- 지금 `error.tsx`의 모양 그대로: 카드(`rounded-md border border-neutral-200 bg-white p-4`) 안에 `예상하지 못한 오류가 발생했습니다.`(`role="alert"`)와 Secondary 버튼 [다시 시도](`onRetry`).
- 그 옆에 Secondary 버튼 [저장 데이터 지우기]: 누르면 `await clear()` 뒤 `window.location.reload()`. 기다리는 동안 비활성이고 글자는 `지우는 중…`. 이 버튼은 확인 단계를 두지 않는다(이미 오류로 화면을 쓸 수 없는 상태이고, 버튼 이름이 하는 일을 말한다).
- 마운트될 때 `console.error(error)`로 오류를 남긴다(개발자 도구에서 원인을 볼 수 있게). 화면에는 오류 내용을 보여 주지 않는다.

### 2. `src/app/error.tsx`

- `ErrorRecovery`를 쓴다. [다시 시도]는 지금처럼 `reset`을 부른다(기존 테스트 유지).

### 3. `src/app/global-error.tsx`

- `'use client'`. Next 16.5 문서대로 `{ error, retry }`를 받는다.
- `<html lang="ko">`와 `<body className="bg-neutral-50 text-neutral-900 antialiased">`를 직접 그리고, `./globals.css`를 import한다. 본문은 `<main className="mx-auto max-w-6xl px-6 py-6">` 안에 `ErrorRecovery`(`onRetry`는 `retry`).
- `DataProvider`, `AppShell`, `useData`를 쓰지 않는다. 이유: 오류가 난 곳이 그 둘이다.
- `<title>SellerDesk · 셀러 운영 대시보드</title>`를 둔다(`global-error`는 `metadata`를 쓸 수 없다).

### 4. 테스트

`src/components/ErrorRecovery.test.tsx` (`// @vitest-environment jsdom`, `vi.mock('@/lib/store', () => ({ clear: vi.fn() }))`):
- 문구와 버튼 두 개가 보인다. [다시 시도] → `onRetry` 한 번
- [저장 데이터 지우기] → `clear`가 한 번 불리고 그 뒤 `window.location.reload`가 불린다(`reload`는 `vi.spyOn`이나 `Object.defineProperty`로 바꿔 둔다). `clear`가 끝나기 전에는 `지우는 중…`으로 비활성
- `console.error`가 받은 `error`로 불린다(`vi.spyOn(console, 'error')`)

`src/app/error.test.tsx`: 기존 테스트를 유지하고 [저장 데이터 지우기]가 보이는지 더한다.

`src/app/global-error.test.tsx` (`// @vitest-environment jsdom`): `renderToString`(react-dom/server)으로 그린 HTML에 `<html lang="ko"`, 오류 문구, 두 버튼 이름이 있다. `<html>`을 `<div>` 안에 그리면 경고가 나므로 `render`를 쓰지 않는다.

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·새 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/app/global-error.tsx`, `src/components/ErrorRecovery.tsx`)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (오류 내용을 화면에 그리지 않음, 저장은 `lib/store.ts`로만)
3. 결과에 따라 `phases/9-data-screen/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 오류 메시지·스택을 화면에 그리지 마라. 이유: 사용자에게 도움이 되지 않고, 사용자 값이 섞여 있을 수 있다. 개발자 도구의 `console.error`로만 남긴다.
- `global-error.tsx`에서 `DataProvider`·`AppShell`·`useData`를 쓰지 마라. 이유: 그 둘에서 난 오류를 잡는 화면이라 같은 오류가 다시 난다.
- `idb-keyval`을 직접 부르지 마라. `clear()`만 쓴다. 이유: 저장 코드는 `lib/store.ts` 한 곳(ADR-003).
- `layout.tsx`를 고치지 마라. 이유: 이번 범위가 아니다.
- `src/lib/`의 함수 동작을 바꾸지 마라.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 이 브랜치에서 고쳤고, 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
