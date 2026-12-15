# Step 7: kpi-grid-width

폭 768~1279px에서 개요의 KPI 숫자가 카드 안에서 줄이 나뉘는 문제(`24,82 / 5,330 / 원`)를 고친다. 이 폭에는 사이드바가 있어 카드 4개를 한 줄에 두면 카드가 좁다.

## 읽어야 할 파일

- `/AGENTS.md`
- `/docs/DESIGN.md`의 "KPI 카드", "레이아웃"의 좁은 화면 규칙(`폭 768px 미만: …` 줄)
- `/src/app/page.tsx`, `/src/app/page.test.tsx`

## 작업

1. `page.test.tsx`의 배치 테스트에서 KPI 격자의 기대 클래스를 `grid-cols-2`, `xl:grid-cols-4`로 고치고, `md:grid-cols-4`가 없는 것도 확인한다. 3줄 요약·확인 필요 격자의 기대값은 그대로다.
2. `page.tsx`의 KPI 격자를 `grid grid-cols-2 gap-4 xl:grid-cols-4`로 바꾼다.

## Acceptance Criteria

```bash
npm run lint    # ESLint 에러 없음
npm run build   # 컴파일 에러 없음
npm run test    # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아래를 확인한다:
   - 바뀐 소스 파일이 `page.tsx`와 `page.test.tsx`뿐인가?
   - ARCHITECTURE.md 디렉토리 구조와 AGENTS.md CRITICAL 규칙을 어기지 않았는가?
3. 결과에 따라 `phases/16-clear-wording/index.json`의 step 7을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `KpiCard`의 글자 크기와 3줄 요약·확인 필요 격자(`md:grid-cols-2`)를 바꾸지 마라. 이유: KPI 격자의 열 수만 바꾸기로 했다.
- 문서(`docs/`, `README.md`)를 고치지 마라. 이유: 이 phase의 문서는 이미 이 브랜치에 반영돼 있다. 문서와 코드가 다르면 코드를 문서에 맞춘다.
- 기존 테스트를 지우거나 약하게 만들지 마라. 규칙이 바뀐 기대값만 새 규칙의 값으로 바꾼다.
