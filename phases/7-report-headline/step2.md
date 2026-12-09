# Step 2: report-headline

주간 리포트 화면의 결론을 문장 한 줄에서 두 칸(성과 / 결정할 일)으로 바꾼다. 개요 KPI 카드는 Step 0의 `formatChangeArrow`를 쓰도록 바꾸되 화면 출력은 그대로 둔다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DESIGN.md`의 "데이터/시맨틱 색상", "카드", "배지", "KPI 카드", "리포트 결론", "타이포그래피" 절
- `/docs/DATA_SPEC.md`의 "리포트 결론" 행 (성과에 증감률과 금액 중 무엇을 쓸지 정하는 규칙)
- `/src/lib/format.ts` (`formatChangeArrow` — Step 0에서 추가, `formatKrw`, `formatInt`, `formatWeek`, `DASH`)
- `/src/lib/metrics/summary.ts` (`reportHeadline` — Step 1에서 바꿈. 성과 조건을 같게 맞춘다)
- `/src/components/KpiCard.tsx`, `/src/components/KpiCard.test.tsx`
- `/src/components/Card.tsx`, `/src/components/Badge.tsx`
- `/src/components/DecisionList.tsx`, `/src/components/DecisionList.test.tsx`
- `/src/app/report/page.tsx`, `/src/app/report/page.test.tsx`
- `/src/app/page.tsx` (`KpiCard` 사용 예)
- `/src/types/index.ts`의 `WeeklyReport`, `Kpis`, `KpiChange`

## 작업

테스트를 먼저 쓰거나 고친 뒤 구현한다.

### 1. `KpiCard` (`src/components/KpiCard.tsx`)

- 증감 계산을 `formatChangeArrow(change, { invert, points: kind === 'pp' })`로 바꾼다. 화면 출력은 지금과 똑같아야 한다.
  - 결과가 있으면 `${text} 전주 대비`, `previousMissing`이면 `전주 데이터 없음`(`text-neutral-500`), `change`가 `null`이면 `—`(`text-neutral-400`).
- tone별 글자 색을 export해 결론에서도 쓴다.
  ```ts
  export const CHANGE_TONE_CLASSES: Record<ChangeTone, string>
  // positive: 'text-emerald-700', negative: 'text-red-600', neutral: 'text-neutral-500'
  ```
- `KpiCard.test.tsx`는 고치지 않는다. 그대로 통과해야 한다.

### 2. `DecisionList` (`src/components/DecisionList.tsx`)

- 지금 파일 안에만 있는 `decisionBadges`(종류별 라벨과 배지 tone)를 이름과 내용 그대로 export한다. 결론도 같은 라벨과 색을 쓴다.
- `DecisionList.test.tsx`는 고치지 않는다.

### 3. 새 컴포넌트 `ReportHeadline` (`src/components/ReportHeadline.tsx`, `ReportHeadline.test.tsx`)

```tsx
export function ReportHeadline({ report }: { report: WeeklyReport }): JSX.Element
```

- `<Card title="결론">` 안에 두 칸을 둔다: `grid gap-4 md:grid-cols-2`(768px 미만은 위아래로 쌓인다).
- `report.headline` 문장은 이 컴포넌트에서 쓰지 않는다.
- **왼쪽 (성과)**
  - 매출 증감 `formatChangeArrow(report.change?.revenue_krw)`와 순이익 증감 `formatChangeArrow(report.change?.profit_krw)`가 둘 다 `null`이 아니면:
    - 라벨 `전주 대비`(`text-xs text-neutral-500`)
    - 그 아래에 매출·순이익을 나란히(`flex flex-wrap gap-x-6 gap-y-2`) 둔다.
    - 각각 이름 `매출`·`순이익`(`text-xs text-neutral-500`)과 값 `text`(`text-2xl font-semibold tabular-nums` + `CHANGE_TONE_CLASSES[tone]`)를 쓴다.
    - 이 조건은 `reportHeadline`이 증감률을 쓰는 조건과 같다.
  - 아니면:
    - 라벨을 `formatWeek(report.week)`(예: `11/23~11/29`)로 둔다.
    - 값은 `formatKrw(report.current.revenue_krw)`, `formatKrw(report.current.profit_krw)`이고 `text-neutral-900`이다. 값이 `—`면 `text-neutral-400`이다.
- **오른쪽 (결정할 일)**
  - 라벨 `결정할 일`(`text-xs text-neutral-500`)
  - 개수는 `reportHeadline`과 같다: 발주 `report.reorder.length`, 광고 축소 `report.ad_loss.length`, 쿠팡 미납 `report.overdue.length`.
  - 합계가 0보다 크면:
    - `${formatInt(합계)}건`(`text-2xl font-semibold tabular-nums text-neutral-900`)
    - 그 아래 `<ul className="mt-2 flex flex-wrap gap-2">`에 `<li>` 세 개를 발주 → 광고 축소 → 쿠팡 미납 순서로 둔다. `key`는 종류(`reorder`, `ad_cut`, `overdue`)다.
    - 각 `<li>`는 `<Badge>`이고, 글자는 `${decisionBadges[kind].label} ${formatInt(개수)}`다(예: `광고 축소 0`).
    - tone은 개수가 0보다 크면 `decisionBadges[kind].tone`, 0이면 `'neutral'`이다.
  - 합계가 0이면 숫자와 목록 없이 `<p className="mt-1 text-sm text-neutral-700">결정할 일이 없습니다</p>`만 둔다.
- 테스트 (`ReportHeadline.test.tsx`, 맨 위 `// @vitest-environment jsdom`)
  - 테스트용 `WeeklyReport`는 파일 안에서 만든다. 결론은 배열의 길이만 쓰므로 `reorder`·`ad_loss`·`overdue`의 원소는 최소 객체여도 된다.
  - 다음 경우를 각각 확인한다.
    - 매출 `0.123`, 순이익 `-0.045`, 발주 2·광고 축소 0·쿠팡 미납 1:
      - `전주 대비`가 보인다.
      - `▲ 12.3%`는 `text-emerald-700`, `▼ 4.5%`는 `text-red-600`이다.
      - `3건`이 보인다.
      - 목록 항목 글자가 순서대로 `['발주 2', '광고 축소 0', '쿠팡 미납 1']`이다.
      - 배지 클래스는 발주 `bg-orange-50`, 광고 축소 `bg-neutral-100`, 쿠팡 미납 `bg-red-50`이다.
    - 매출 `0.0004`, 순이익 `-0.0004`: 두 값 모두 `0.0%`이고 `text-neutral-500`이다. `▲`·`▼`·`-0.0%`가 없다.
    - 전주 없음(`previous`·`change`가 `null`), 결정할 일 0건:
      - 라벨이 `11/23~11/29`이고 `전주 대비`는 없다.
      - 금액 `12,345,678원`·`3,456,789원`은 `text-neutral-900`이다.
      - `결정할 일이 없습니다`가 보인다.
      - 목록(`listitem`)과 `건`으로 끝나는 합계가 없다.
    - `change.profit_krw`와 `current.profit_krw`가 `null`: 라벨이 주 날짜이고, 순이익 값이 `—`이며 `text-neutral-400`이다.

### 4. 리포트 화면 (`src/app/report/page.tsx`, `page.test.tsx`)

- 결론 `<Card title="결론">…</Card>`을 `<ReportHeadline report={report} />`로 바꾼다. ①~④는 그대로다.
- `page.test.tsx`:
  - 결론 문장을 `getByText`로 확인하던 줄을 지운다.
  - 대신 결론 섹션(`screen.getByRole('heading', { name: '결론' }).closest('section')`) 안에서 다음을 확인한다.
    - `전주 대비`
    - `▲ 23.3%`(`text-emerald-700`)와 `▲ 26.4%`
    - `3건`
    - `발주 1`, `광고 축소 1`, `쿠팡 미납 1`
  - `screen.queryByText(model.report!.headline)`이 `null`인지 확인한다. 문장은 화면에 없고 엑셀에만 들어간다.
  - 제목 순서(`결론`, `① 3줄 요약`, … `④ SKU 상세`) 확인과 나머지 테스트는 그대로 둔다.

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·새 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (새 파일은 `src/components/ReportHeadline.tsx`와 그 테스트뿐)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`dangerouslySetInnerHTML` 없음, 계산은 `src/lib` 함수만 사용)
3. 결과에 따라 `phases/7-report-headline/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `KpiCard.test.tsx`와 `DecisionList.test.tsx`의 기대값을 바꾸지 마라. 이유: 이번 변경은 코드를 옮기는 것이라 개요 카드와 결정할 일 목록의 출력이 같아야 한다.
- `src/lib/`(`reportHeadline`, `summaryLines`, `formatChangeArrow`, 엑셀)와 `src/types/index.ts`를 고치지 마라. 이유: 앞 step에서 끝냈고, 결론 문장은 엑셀에 그대로 쓴다.
- `KpiCompareTable`과 ①~④ 카드를 고치지 마라. 이유: 이번 범위는 결론뿐이다. ③ KPI 표는 `+23.3%` 형식을 그대로 쓴다.
- 결론에 툴팁, 링크, 버튼을 더하지 마라. 이유: 문서에 없는 기능이다. 근거로 가는 링크는 ② 결정할 일 목록이 맡는다.
- `dangerouslySetInnerHTML`을 쓰지 마라. 이유: AGENTS.md CRITICAL 규칙이다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 이 브랜치에서 고쳤고, 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라. 예외는 위 4의 `page.test.tsx` 결론 문장 확인 한 줄뿐이다.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
