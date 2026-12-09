# Step 4: data-page

앞 step들에서 만든 컴포넌트로 `/data` 데이터 화면을 조립하고, 사이드바 맨 아래 메뉴에 "데이터"를 더한다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/PRD.md`의 "화면"(`/data`, 공통 사이드바) 절
- `/docs/UX_GUIDE.md`의 "단계 전환 규칙", "데이터 화면 (4순위)" 절
- `/docs/DESIGN.md`의 "레이아웃", "타이포그래피" 절
- `/docs/BROWSER_TESTING.md`의 S1-3(메뉴 순서), S7, S11-1
- `/src/components/UploadPanel.tsx`, `/src/components/CoverageTable.tsx`, `/src/components/SettingsForm.tsx`, `/src/components/ResetDataButton.tsx` (이전 step들)
- `/src/components/PageHeader.tsx` (`PageHeader`, `periodSubtitle`), `/src/components/Card.tsx`
- `/src/components/Sidebar.tsx`, `/src/components/Sidebar.test.tsx`
- `/src/app/inventory/page.tsx`, `/src/app/inventory/page.test.tsx` (페이지와 테스트 형식)

## 작업

테스트를 먼저 쓴 뒤 구현한다.

### 1. `/data` 페이지 (`src/app/data/page.tsx`)

- `'use client'`. 다른 페이지처럼 `!ready || model === null`이면 `<p role="status">불러오는 중…</p>`.
- 위에서부터(`space-y-6`):
  1. `PageHeader` 제목 `데이터`, 부제 `periodSubtitle(model)`
  2. `UploadPanel`
  3. `Card` 제목 `보유 데이터 현황` 안에 `CoverageTable coverage={model.coverage}`
  4. `Card` 제목 `설정` 안에 `SettingsForm`
  5. `ResetDataButton`: 맨 아래에 다른 버튼과 떨어뜨려 둔다(위에 `border-t border-neutral-200 pt-6`처럼 선과 간격을 둔 영역). 샘플 모드에서는 컴포넌트가 아무것도 그리지 않는다
- 이 화면의 Primary 버튼은 업로드 영역의 [파일 선택] 하나다.

### 2. 사이드바 메뉴 (`src/components/Sidebar.tsx`)

- `NAV_ITEMS` 맨 끝에 `{ href: '/data', label: '데이터' }`를 더한다. 메뉴는 개요, SKU 성과, 재고·발주, 주간 리포트, 데이터 순서다.

### 3. 테스트

`src/app/data/page.test.tsx` (`// @vitest-environment jsdom`, `useData` mock. 하위 컴포넌트는 mock하지 않고 실제로 그린다):
- 불러오는 중이면 `불러오는 중…`만
- 샘플 모드: 제목 `데이터`, 업로드 안내, `보유 데이터 현황`, `설정`의 순서(문서 순서로 비교), [내 데이터 지우기] 없음, 화면의 Primary 버튼(`bg-blue-700`)이 [파일 선택] 하나
- 내 데이터 모드: [내 데이터 지우기]가 설정 카드보다 뒤에 있다

`src/components/Sidebar.test.tsx`:
- 메뉴 링크 5개가 위 순서이고 `데이터`의 `href`가 `/data`
- 경로가 `/data`일 때 `데이터`가 `aria-current="page"`

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·새 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/app/data/page.tsx`)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (페이지는 `useData()`의 값을 그리기만 함)
3. 결과에 따라 `phases/9-data-screen/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 페이지에서 계산하거나 저장소(`lib/store`)를 부르지 마라. 이유: 계산은 `lib`, 상태와 저장은 `DataProvider`가 맡는다.
- 경고 상자(`WarningBox`)를 이 화면에 더하지 마라. 이유: PRD `/data` 화면 구성에 없고, 상품 마스터 안내는 업로드 결과가 보여 준다.
- 샘플 배너 링크, 빈 상태 링크, 알림 띠, 오류 화면을 이 step에서 바꾸지 마라. 이유: 다음 step들의 범위다.
- `src/lib/`의 함수 동작을 바꾸지 마라.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 이 브랜치에서 고쳤고, 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
