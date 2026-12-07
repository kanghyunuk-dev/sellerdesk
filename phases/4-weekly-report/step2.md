# Step 2: review-fixes

PR 리뷰에서 나온 사소한 문제 2건을 고치고, 개발 서버가 `AGENTS.md`를 고치지 않게 설정한다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 현재 코드와 테스트를 파악하라:

- `/AGENTS.md`
- `/src/components/ExcelDownloadButton.tsx`, `/src/components/ExcelDownloadButton.test.tsx`
- `/src/lib/report/workbook.ts`, `/src/lib/report/workbook.test.ts`
- `/next.config.ts`

## 작업

1·2번은 테스트를 먼저 고친 뒤 구현을 고친다.

### 1. 임시 URL 해제를 늦춘다 (`src/components/ExcelDownloadButton.tsx`)

지금은 `link.click()` 바로 뒤 `finally`에서 `URL.revokeObjectURL(url)`을 부른다. Safari 등 일부 브라우저는 클릭 뒤 다운로드를 시작하기 전에 URL이 해제되면 다운로드에 실패한다.

- `link.remove()`는 지금처럼 바로 한다. `URL.revokeObjectURL(url)`은 `window.setTimeout`으로 10초(`10_000`ms) 뒤에 부른다. `click()`이 예외를 던져도 해제는 예약되어야 한다(지금의 `finally` 구조 유지).
- 버튼 상태(`만드는 중…` → `엑셀 다운로드`, 실패 문구)는 지금 그대로다. 해제를 기다리느라 버튼을 막지 않는다.
- 테스트 (`ExcelDownloadButton.test.tsx`): 기존 "내려받은 뒤 임시 URL을 해제한다" 테스트의 해제 확인을 바꾼다. 클릭과 다운로드가 끝난 직후에는 `revokeObjectURL`이 아직 불리지 않았고, 타이머를 10초 진행하면 `objectUrl`로 정확히 한 번 불린다. 가짜 타이머를 쓰면 `userEvent.setup({ advanceTimers: vi.advanceTimersByTime })`처럼 user-event와 맞추고, 테스트가 끝나면 진짜 타이머로 되돌린다. 나머지 기대값(파일 이름, Blob 타입, `click` 호출, 버튼 상태, 실패 문구)은 그대로 둔다.

### 2. AI 코멘트를 넓은 B열에 넣는다 (`src/lib/report/workbook.ts`)

지금은 `요약` 시트에서 AI 코멘트 본문을 너비 48인 A열에 넣는다. 줄바꿈이 켜진 넓은 열은 B열(너비 100)이다.

- `comment`가 있으면 빈 줄 다음 한 행에 A열 `AI 코멘트 (AI 생성 · 수치는 표 기준)`, B열 `comment`를 넣는다(`결론` 행과 같은 모양). A열에 따로 준 `alignment` 설정은 지운다.
- 테스트 (`workbook.test.ts`): 코멘트가 있으면 `A11`이 제목, `B11`이 코멘트 문장, `A12`·`B12`는 비어 있다. 코멘트가 없을 때의 기대값(`actualRowCount` 7, `A11`·`A12` 빈 칸)은 그대로다. 수식처럼 보이는 코멘트(`=1+1…`)가 문자열 셀로 저장된다는 확인도 그대로 둔다.

### 3. 개발 서버가 `AGENTS.md`를 고치지 않게 한다 (`next.config.ts`)

Next.js 16은 `next dev`를 시작할 때 `AGENTS.md` 끝에 AI용 안내 블록을 자동으로 넣는다. 이 저장소의 `AGENTS.md`는 step마다 Codex에 주는 규칙 문서라 직접 관리한다.

```ts
const nextConfig: NextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false },
};
```

- 위 두 설정만 더한다. 왜 끄는지 한 줄 한국어 주석을 단다(`AGENTS.md`는 직접 관리하는 규칙 문서라 `next dev`가 고치지 않게 한다).
- 설정 파일이라 테스트 파일은 만들지 않는다. `npm run build`가 Next.js 설정 검증을 통과하는지로 확인한다(알 수 없는 키가 있으면 build가 경고하거나 실패한다). build 출력에 설정 경고가 없는지 확인한다.

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러와 next.config 경고 없음
npm run test    # 기존·수정 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (새 파일 없음)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가·버전 변경 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가?
3. 결과에 따라 `phases/4-weekly-report/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `npm run dev`(`next dev`)를 실행하지 마라. 이유: 이 step의 설정이 들어가기 전의 `next dev`는 `AGENTS.md`에 블록을 써서 커밋에 섞인다.
- `AGENTS.md`, `CLAUDE.md`, `docs/`, `src/types/index.ts`, `package.json`, `package-lock.json`, `.gitignore`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 이 step의 범위가 아니다.
- `workbook.ts`의 다른 시트(`결정할 일`, `KPI`, `SKU 상세`)와 `요약` 시트의 다른 행을 바꾸지 마라. KPI 시트의 계산 불가 값은 빈 칸으로 둔다. 이유: 숫자 열을 엑셀에서 합계·정렬할 수 있게 한 명세다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라. 바꿀 수 있는 기대값은 1번의 해제 시점과 2번의 코멘트 위치뿐이다.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지). 이유: 이 브랜치는 이미 push되어 있다.
