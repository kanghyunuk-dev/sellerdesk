# Step 6: app-notices

화면 위 알림 띠 두 가지를 만든다. 브라우저에 저장하지 못했을 때(`storageError`)와 저장된 데이터를 읽지 못했을 때(`loadError`)다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/PRD.md`의 "상태별 화면"(브라우저 저장 실패, 저장된 데이터를 읽지 못함) 절
- `/docs/ARCHITECTURE.md`의 "상태 관리", "오류 처리" 절
- `/docs/DESIGN.md`의 "경고와 빈 상태"(화면 위 알림 띠) 절
- `/docs/UX_GUIDE.md`의 "피드백", "접근성" 절
- `/docs/BROWSER_TESTING.md`의 S11-4
- `/src/components/DataProvider.tsx` (`storageError`, `loadError`)
- `/src/components/SampleBanner.tsx`와 테스트 (같은 자리·크기의 띠)
- `/src/components/AppShell.tsx`, `/src/components/AppShell.test.tsx`

## 작업

테스트를 먼저 쓴 뒤 구현한다.

### 1. `AppNotices` (`src/components/AppNotices.tsx`)

```tsx
export function AppNotices(): JSX.Element | null
```

`useData()`의 `storageError`, `loadError`를 쓴다. 둘 다 `false`면 `null`.

- 띠 모양: 샘플 배너와 같은 자리·크기(`border-b`, 안쪽 `<p className="mx-auto max-w-6xl px-6 py-2.5 text-sm">`)이고 색만 `border-red-200 bg-red-50 text-red-700`(DESIGN).
- `loadError`: `저장된 데이터를 읽지 못했습니다. 데이터 화면에서 파일을 다시 올려 주세요` 뒤에 `데이터 화면으로 →`(`next/link`, `/data`, Text 버튼). 경로가 `/data`(또는 `/data/`로 시작)이면 문장은 두고 링크만 뺀다(`usePathname`).
- `storageError`: `브라우저에 저장할 수 없어 새로고침하면 사라집니다`.
- 둘 다 참이면 두 띠를 위의 순서(`loadError` 먼저)로 모두 보인다.
- 각 띠의 글은 `role="alert"`로 둔다(UX_GUIDE: 실패 문구).

### 2. `AppShell` (`src/components/AppShell.tsx`)

- `<AppNotices />`를 `<SampleBanner />` 바로 위에 둔다(DESIGN: 샘플 배너보다 위).

### 3. 테스트

`src/components/AppNotices.test.tsx` (`// @vitest-environment jsdom`, `useData` mock, `next/navigation` mock):
- 둘 다 `false` → 아무것도 그리지 않는다
- `loadError` → 문장(`role="alert"`)과 `데이터 화면으로 →`의 `href`가 `/data`
- `loadError`이고 경로 `/data` → 문장은 있고 링크는 없다
- `storageError` → `브라우저에 저장할 수 없어 새로고침하면 사라집니다`
- 둘 다 → 두 문장이 `loadError` 먼저

`src/components/AppShell.test.tsx`: 알림 띠가 샘플 배너보다 문서에서 앞에 있다(둘 다 보이는 mock 값으로 확인).

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·새 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/components/`에 파일 추가)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가?
3. 결과에 따라 `phases/9-data-screen/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 띠에 닫기 버튼이나 자동으로 사라지는 타이머를 넣지 마라. 이유: 문서에 없는 기능이다. `loadError`는 다시 저장하면, `storageError`는 새로고침하면 사라진다.
- 알림 띠 문구를 바꾸지 마라. 이유: PRD 상태별 화면의 고정 문구이고 브라우저 확인 시나리오가 이 글자로 찾는다.
- `DataProvider`의 `storageError`·`loadError` 규칙을 바꾸지 마라. 이유: step 0에서 테스트로 정했다.
- 오류 화면(`error.tsx`, `global-error.tsx`)을 이 step에서 바꾸지 마라. 이유: 다음 step의 범위다.
- `src/lib/`의 함수 동작을 바꾸지 마라.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 이 브랜치에서 고쳤고, 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
