# Step 3: mobile-layout

폭 768px 미만에서 페이지 내용이 화면 폭에 맞게 쌓이도록 한다. 개요 차트의 범례가 세로축 글자와 겹치는 것도 고친다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DESIGN.md`의 "레이아웃" 절, "페이지 머리" 절(768px 미만에서 버튼을 아래 줄로), "차트 (6순위)" 절(범례 아래 여백 12px)
- `/docs/BROWSER_TESTING.md`의 S14
- `/src/app/page.tsx`와 테스트 (개요의 KPI 4열 그리드, 3줄 요약·확인 필요 2열 그리드)
- `/src/components/PageHeader.tsx`와 테스트
- `/src/components/TrendChart.tsx`와 테스트
- `/src/components/ReportHeadline.tsx` (이미 `md:grid-cols-2`로 좁은 화면에서 쌓인다. 바꿀 필요가 없는지 확인만 한다)
- 표 컴포넌트(`SkuTable`, `ReorderTable`, `OverdueTable`, `KpiCompareTable`, `CoverageTable`, `SettlementTable`): 모두 바깥에 `overflow-x-auto`가 있는지 확인만 한다
- 다른 페이지(`src/app/sku`, `src/app/inventory`, `src/app/report`, `src/app/data`)에서 고정 열 그리드(`grid-cols-2` 이상을 `md:` 없이 쓰는 곳)를 찾는다: `grep -rn "grid-cols" src/app src/components`

## 작업

테스트를 먼저 고치거나 더한 뒤 구현한다. Tailwind의 `md:`(768px) 접두사로 나눈다.

### 1. 개요 (`src/app/page.tsx`)

- KPI 그리드: 768px 미만 2열, 이상 4열(`grid-cols-2 md:grid-cols-4`).
- 3줄 요약·확인 필요 그리드: 768px 미만 1열, 이상 2열(`grid-cols-1 md:grid-cols-2` 또는 `md:grid-cols-2`).
- 테스트: 두 그리드의 클래스를 확인한다.

### 2. 다른 화면의 고정 열 그리드

- 위 `grep` 결과 중 `md:` 없이 2열 이상인 그리드가 있으면 같은 방식으로 768px 미만 1열로 바꾼다(KPI 카드만 예외로 2열). 없으면 바꾸지 않는다. 바꾼 곳은 그 페이지·컴포넌트 테스트에 클래스 확인을 더한다.

### 3. 페이지 머리 (`src/components/PageHeader.tsx`)

- 768px 미만에서 제목·부제와 버튼이 한 줄에 들어가지 않으면 버튼이 아래 줄로 내려가게 한다(예: `flex flex-wrap items-start justify-between gap-4`, 제목 묶음에 `min-w-0`). 768px 이상의 모양은 지금과 같다.
- 테스트: `header`에 `flex-wrap`이 있다.

### 4. 추세 차트 범례 (`src/components/TrendChart.tsx`)

- 위쪽 범례와 세로축 맨 위 눈금 글자(`2,600만`)가 겹친다. 범례 아래에 12px 여백을 둔다(예: `<Legend wrapperStyle={{ paddingBottom: 12 }} … />`). 다른 차트 설정은 바꾸지 않는다.
- 테스트: jsdom에서 recharts가 크기 0으로 그려 범례가 안 나올 수 있다. 테스트로 확인하기 어려우면 `Legend`에 넘기는 값을 확인하는 대신 이 항목은 브라우저 확인(S1-7)에 맡기고, 기존 테스트가 통과하는 것만 확인한다.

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
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가?
3. 결과에 따라 `phases/12-mobile-polish/index.json`의 step 3을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 768px 이상(데스크톱)의 모양을 바꾸지 마라(범례 여백 제외). 이유: 데스크톱 화면은 이미 확인을 마쳤다.
- 표를 카드 목록 등 다른 모양으로 바꾸지 마라. 이유: 문서는 좁은 화면에서 표를 가로로 스크롤한다고 정했다.
- 사이드바·`AppShell`은 바꾸지 마라. 이유: step 2에서 했다.
- JS로 화면 폭을 재지 마라. 이유: CSS로 충분하다.
- 기존 테스트를 지우거나 약하게 만들지 마라.
