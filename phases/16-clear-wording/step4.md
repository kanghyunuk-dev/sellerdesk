# Step 4: trend-table-gap

개요 화면 맨 아래에 약 300px의 빈 공간이 생겨 사이드바가 먼저 끝난 것처럼 보이는 문제를 고친다.

원인: 추세 차트 아래의 화면 읽기용 표(`<table className="sr-only">`)다. `sr-only`는 높이를 1px로 줄이지만 `<table>`은 높이가 내용보다 작아지지 않는다. 보이지 않는 336px 표가 `position: absolute`로 남아 페이지를 아래로 늘린다.

## 읽어야 할 파일

- `/AGENTS.md`
- `/docs/DESIGN.md`의 "차트 (6순위)" > 화면 읽기 프로그램을 위한 표
- `/src/components/TrendChart.tsx`, `TrendChart.test.tsx`

## 작업

테스트를 먼저 고친다(`TrendChart.test.tsx`).
- 표(`getByRole('table', { name: '주별 매출·순이익' })`)의 부모가 `sr-only` 클래스를 가진 `div`다.
- 표 자신에는 `sr-only` 클래스가 없다.
- 제목(caption), 열 머리, 12주 행의 값을 확인하는 지금 테스트는 그대로 둔다.

그다음 `TrendChart.tsx`에서 표를 `<div className="sr-only">`로 감싸고 `<table>`의 `className="sr-only"`를 지운다. 표의 내용은 바꾸지 않는다.

같은 방식(`<table … sr-only>`)을 쓰는 곳이 더 있는지 `git grep -n "sr-only" -- src`로 확인한다. 있으면 같은 방법으로 고치고, `<span>`의 `sr-only`는 문제가 없으므로 그대로 둔다.

## Acceptance Criteria

```bash
npm run lint    # ESLint 에러 없음
npm run build   # 컴파일 에러 없음
npm run test    # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아래를 확인한다:
   - 화면 읽기용 표의 내용(caption, 열 머리, 행)이 그대로인가?
   - 빈 공간이 실제로 없어졌는지는 리뷰에서 브라우저로 확인한다. 이 step에서는 개발 서버나 브라우저를 띄우지 않는다.
   - ARCHITECTURE.md 디렉토리 구조와 AGENTS.md CRITICAL 규칙을 어기지 않았는가?
3. 결과에 따라 `phases/16-clear-wording/index.json`의 step 4을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 표를 지우거나 `hidden`·`display: none`·`aria-hidden`으로 감추지 마라. 이유: 화면 읽기 프로그램이 읽지 못한다.
- 차트의 모양, 높이, 색을 바꾸지 마라.
- `globals.css`나 레이아웃(`AppShell`)에 `overflow-hidden`을 넣어 가리지 마라. 이유: 원인은 표이고, 다른 화면의 스크롤에 영향을 준다.
- 문서(`docs/`, `README.md`)를 고치지 마라. 이유: 이 phase의 문서는 이미 이 브랜치에 반영돼 있다. 문서와 코드가 다르면 코드를 문서에 맞춘다.
- 기존 테스트를 지우거나 약하게 만들지 마라. 규칙이 바뀐 기대값만 새 규칙의 값으로 바꾼다.
