# Step 2: mobile-nav

폭 768px 미만에서 사이드바 대신 위쪽 머리(제품명 + 가로로 스크롤하는 메뉴)를 보여 준다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DESIGN.md`의 "레이아웃" 절(768px 미만 위쪽 머리, 사이드바 아래 줄 숨김, 본문 여백)
- `/docs/PRD.md`의 "모바일 (폭 390px, 6순위)" 행
- `/docs/BROWSER_TESTING.md`의 S14-1, S14-5, S6-1
- `/src/components/Sidebar.tsx`와 테스트
- `/src/components/AppShell.tsx`와 테스트

## 작업

테스트를 먼저 고치거나 더한 뒤 구현한다. Tailwind의 `md:`(768px) 접두사로 나눈다. JS로 화면 폭을 재지 않는다.

### 1. `Sidebar` (`src/components/Sidebar.tsx`)

- 같은 `<aside>`와 같은 `<nav aria-label="주 메뉴">` 하나를 화면 폭에 따라 다르게 배치한다. 메뉴를 두 번 그리지 않는다. 이유: 화면 읽기 프로그램과 Tab 순서에 메뉴가 두 번 나온다.
- 768px 이상: 지금과 같다(왼쪽 `w-56`, 세로 메뉴, 맨 아래 데이터 상태·기준일·환율).
- 768px 미만:
  - `<aside>`는 전체 폭, `border-b border-neutral-200 bg-white`, 오른쪽 테두리 없음.
  - 제품명 "SellerDesk"는 보이고 "셀러 운영 대시보드"는 숨긴다(`hidden md:block`).
  - 메뉴 `<ul>`은 한 줄 가로 배치(`flex`), 넘치면 가로 스크롤(`overflow-x-auto`). 항목은 줄바꿈하지 않는다(`whitespace-nowrap`, `shrink-0`).
  - 활성 표시(`aria-current="page"`, 파란 배경)와 개요의 빨간 개수(숨김 글자 "확인 필요 " 포함)는 그대로다.
  - 데이터 상태·기준일·환율 줄은 숨긴다(`hidden md:block` 등). DOM에는 남아 있어도 된다.
- 테스트: 메뉴 링크가 5개 한 번씩만 있다(`getAllByRole('link')`), 데이터 상태 줄을 감싼 요소에 `hidden`과 `md:` 표시 클래스가 있다, "셀러 운영 대시보드"에 `hidden`이 있다, `<ul>`에 `overflow-x-auto`가 있다. jsdom은 미디어 쿼리를 계산하지 않으므로 클래스로 확인한다.

### 2. `AppShell` (`src/components/AppShell.tsx`)

- 768px 미만에서는 위아래로 쌓는다(`flex-col`), 768px 이상은 지금처럼 가로(`md:flex-row`).
- 본문 `<main>`의 여백: 768px 미만 `px-4 py-4`, 이상 `md:px-6 md:py-6`. `max-w-6xl mx-auto`는 그대로.
- 페이지 전체가 가로로 스크롤되지 않게 본문 쪽에 `min-w-0`을 유지한다.
- 테스트: 바깥 요소와 `<main>`의 클래스를 확인한다.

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
   - ADR 기술 스택을 벗어나지 않았는가? (Tailwind만, 새 의존성 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가?
3. 결과에 따라 `phases/12-mobile-polish/index.json`의 step 2를 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 햄버거 버튼, 펼침 메뉴, 아래쪽 탭 바를 만들지 마라. 이유: 문서는 가로로 스크롤하는 메뉴 한 줄로 정했다.
- `window.matchMedia`나 `resize` 이벤트로 폭을 재지 마라. 이유: CSS로 충분하고, 서버 렌더링과 처음 그린 화면이 달라진다.
- 메뉴 항목, 순서, 문구를 바꾸지 마라.
- 페이지 내용의 레이아웃(KPI 열 수 등)은 바꾸지 마라. 이유: step 3 범위다.
- 기존 테스트를 지우거나 약하게 만들지 마라.
