# Step 3: review-fixes

코드 리뷰 지적을 고친다. 주간 리포트의 결론 문장(`reportHeadline`, 엑셀·메신저용)과 화면 결론(`ReportHeadline`)이 각자 계산하던 두 가지를 `src/lib`의 순수 함수 하나로 합친다.
- 증감률을 보여 줄지 금액을 보여 줄지
- 결정할 일의 종류별 개수와 합계

이유: 두 곳의 조건이 어긋날 수 있다. 예를 들어 지금 `reportHeadline`은 `null`만 확인하고, 화면은 유한한 숫자인지 확인한다. 또 계산은 `src/lib`에서 한다는 규칙도 지킨다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "리포트 결론" 행, `/docs/DESIGN.md`의 "리포트 결론" 절
- `/src/lib/metrics/summary.ts`, `/src/lib/metrics/summary.test.ts` (`reportHeadline` — Step 1)
- `/src/lib/format.ts` (`formatChangeArrow` — Step 0)
- `/src/components/ReportHeadline.tsx`, `/src/components/ReportHeadline.test.tsx` (Step 2)
- `/src/types/index.ts`의 `WeeklyReport`

## 작업

테스트를 먼저 쓴 뒤 구현한다.

### 1. `headlineParts` (`src/lib/metrics/summary.ts`)

```ts
export interface HeadlineParts {
  showChange: boolean;
  counts: { reorder: number; ad_cut: number; overdue: number };
  total: number;
}

export function headlineParts(report: Omit<WeeklyReport, 'headline'>): HeadlineParts
```

- `showChange`: `report.change?.revenue_krw`와 `report.change?.profit_krw`가 둘 다 유한한 숫자(`Number.isFinite`)면 `true`다. `change`가 `null`이거나, 둘 중 하나가 `null`·`NaN`·`Infinity`면 `false`다.
- `counts`: `reorder`는 `report.reorder.length`, `ad_cut`은 `report.ad_loss.length`, `overdue`는 `report.overdue.length`다.
- `total`: 세 개수의 합.
- 테스트 (`summary.test.ts`에 `describe('headlineParts', …)` 추가):
  - 매출·순이익 증감이 둘 다 숫자면 `showChange`가 `true`다. 이때 발주 2·광고 축소 1·쿠팡 미납 3이면 `counts`가 `{ reorder: 2, ad_cut: 1, overdue: 3 }`, `total`이 `6`이다.
  - `change`가 `null`이면 `false`, `counts`는 모두 0, `total`은 0이다.
  - `profit_krw`만 `null`이면 `false`다.
  - `revenue_krw`가 `NaN`이면 `false`다.
  - `revenue_krw`가 `Infinity`이면 `false`다.

### 2. `reportHeadline`이 `headlineParts`를 쓰게 바꾸기 (같은 파일)

- 성과를 고르는 조건을 `showChange`로 바꾼다.
- 판단의 개수와 합계는 `counts`와 `total`로 만든다.
- 결과 문장은 지금과 같다. 기존 `reportHeadline` 테스트 네 개는 고치지 않고 그대로 통과해야 한다.
- 새 테스트를 하나 더한다: `change.revenue_krw`가 `NaN`이면 금액형 성과다. 예: `11/23~11/29 매출 12,345,678원, 순이익 3,456,789원. 결정할 일이 없습니다.`

### 3. `ReportHeadline`이 `headlineParts`를 쓰게 바꾸기 (`src/components/ReportHeadline.tsx`)

- 컴포넌트 안에서 `showChange`, 종류별 개수, 합계를 직접 계산하던 코드를 `headlineParts(report)`의 결과로 바꾼다.
  - 지금 코드: `formatChangeArrow` 결과 두 개가 `null`인지로 정하는 `showChange`, `decisionCounts`, `reduce` 합계
- `showChange`가 `true`일 때 값은 `formatChangeArrow(report.change?.revenue_krw)`, `formatChangeArrow(report.change?.profit_krw)`의 `text`와 `tone`이다. 이때 둘은 `null`이 아니다.
- 배지는 지금처럼 발주 → 광고 축소 → 쿠팡 미납 순서로 그린다. 종류 키(`reorder`, `ad_cut`, `overdue`)로 `counts`와 `decisionBadges`를 함께 찾는다.
- 화면 출력은 지금과 같다. `ReportHeadline.test.tsx`와 `src/app/report/page.test.tsx`의 기존 테스트는 고치지 않고 그대로 통과해야 한다.

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·새 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (새 파일 없음)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib`에서 react·next import 없음, 계산은 `src/lib` 함수로)
3. 결과에 따라 `phases/7-report-headline/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 결론 문장의 형식과 화면 결론의 모양·문구·색을 바꾸지 마라. 이유: 이번 step은 계산 위치를 합치는 리팩터링이다. 기존 테스트가 그대로 통과해야 한다.
- `formatChangeRate`, `formatChangeArrow` 등 `src/lib/format.ts`의 동작을 바꾸지 마라. 이유: KPI 표, 3줄 요약, 개요 카드가 지금 형식을 쓴다.
- `KpiCard.tsx`, `DecisionList.tsx`의 export(`CHANGE_TONE_CLASSES`, `decisionBadges`)를 옮기거나 이름을 바꾸지 마라. 이유: 결론은 KPI 카드·결정할 일 목록과 같은 색을 써야 하므로 원본에서 가져오는 것이 맞다.
- `summaryLines`, `WeeklyReport` 타입, `src/lib/report/`를 고치지 마라. 이유: 범위가 아니다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
