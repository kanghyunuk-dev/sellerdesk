# Step 0: report-summary

주간 리포트의 결론 문장과 3줄 요약 문구를 `docs/DATA_SPEC.md`의 새 형식으로 바꾼다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "리포트 결론", "3줄 요약" 행
- `/docs/UX_GUIDE.md`의 "문구" 절(리포트한 주는 "지난주"가 아니라 날짜로 쓴다)
- `/src/lib/metrics/summary.ts`, `/src/lib/metrics/summary.test.ts`
- `/src/lib/metrics/dashboard.ts`(`computeReport`), `/src/lib/metrics/dashboard.test.ts`
- `/src/lib/format.ts`(`formatWeek`, `formatKrw`, `formatChangeRate`)
- `/src/app/report/page.test.tsx`
- `/src/types/index.ts`의 `WeeklyReport`, `Kpis`, `KpiChange`

## 작업

테스트를 먼저 고친 뒤 구현을 고친다.

### 1. 리포트 결론 (`src/lib/metrics/summary.ts`)

```ts
export function reportHeadline(report: Omit<WeeklyReport, 'headline'>): string
```

- 지금의 `reportHeadline(reorderCount, adLossCount, overdueCount)`를 위 시그니처로 바꾼다. 개수는 `report.reorder`, `report.ad_loss`, `report.overdue`의 길이다.
- 결과는 `<성과> · <판단>` 한 문장이다(가운데 ` · `).
  - 성과: `report.change`가 있고 `revenue_krw`와 `profit_krw`가 둘 다 `null`이 아니면 `전주 대비 매출 ${formatChangeRate(매출)}, 순이익 ${formatChangeRate(순이익)}`. 하나라도 없으면(전주 없음 포함) `${formatWeek(report.week)} 매출 ${formatKrw(current.revenue_krw)}, 순이익 ${formatKrw(current.profit_krw)}`. 순이익이 `null`이면 `formatKrw`가 "—"를 돌려주는 그대로 쓴다.
  - 판단: 지금 문구 그대로다. 합계가 0보다 크면 `결정할 일 n건 — 발주 a · 광고 축소 b · 쿠팡 미납 c`, 0이면 `이번 주 결정할 일은 없습니다`.
- 테스트 (`summary.test.ts`의 `reportHeadline`): 기존 두 테스트를 아래 세 경우로 바꾼다. 기대값은 정확한 문장으로 쓴다. 음수 기호는 `formatChangeRate`가 쓰는 `−`(U+2212)다.
  - 매출 +12.3%, 순이익 −4.5%, 발주 2·광고 축소 1·쿠팡 미납 3 → `전주 대비 매출 +12.3%, 순이익 −4.5% · 결정할 일 6건 — 발주 2 · 광고 축소 1 · 쿠팡 미납 3`
  - 전주 없음(`previous`·`change`가 `null`), 0건 → `11/23~11/29 매출 12,345,678원, 순이익 3,456,789원 · 이번 주 결정할 일은 없습니다`
  - `change.profit_krw`가 `null`이고 `current.profit_krw`도 `null`, 발주 1건 → `11/23~11/29 매출 12,345,678원, 순이익 — · 결정할 일 1건 — 발주 1 · 광고 축소 0 · 쿠팡 미납 0`

### 2. 3줄 요약 (`summaryLines`, 같은 파일)

- ①: `지난주(11/23~11/29) 매출 …`의 앞부분을 `${formatWeek(week)} 매출 …`로 바꾼다. 뒤(순이익, 마진율, `전주 대비 …` 또는 `전주 데이터 없음.`)는 그대로다. 예: `11/23~11/29 매출 12,345,678원, 순이익 3,456,789원(마진율 28.0%). 전주 데이터 없음.`
- ②: "발주가 필요한 SKU"를 "품절·품절 위험 SKU"로 바꾼다. 없으면 `품절·품절 위험 SKU는 없습니다.`, 있으면 `품절·품절 위험 SKU는 n개입니다. 가장 급한 SKU는 <상품명 또는 SKU>(<품절 | 소진 예상 n일>)입니다.` 가장 급한 SKU를 고르는 방법과 괄호 안 문구는 그대로다.
- ③은 바꾸지 않는다.
- 테스트 (`summary.test.ts`의 `summaryLines`): ①과 ②의 기대값만 새 문구로 바꾼다.

### 3. 호출부 (`src/lib/metrics/dashboard.ts`)

- `computeReport`에서 `headline` 없이 리포트 객체를 만든 뒤 `reportHeadline`에 넘겨 `headline`을 채운다. `reorder`는 지금처럼 품절·품절 위험만 들어간 목록이다.
- 테스트 (`dashboard.test.ts`):
  - 3줄 요약 기대값(①의 `지난주(11/23~11/29)`, ②의 "발주가 필요한 SKU")을 새 문구로 바꾼다.
  - "확인 필요 항목을 우선순위대로 정리하고…" 테스트의 `headline` 기대값: 이 fixture는 전주 데이터가 없으므로 성과가 금액형이다. `${formatWeek(week)} 매출 ${formatKrw(model.report.current.revenue_krw)}, 순이익 ${formatKrw(model.report.current.profit_krw)} · 결정할 일 6건 — 발주 3 · 광고 축소 2 · 쿠팡 미납 1`로 만들어 `toBe`로 비교한다.

### 4. 리포트 화면 테스트 (`src/app/report/page.test.tsx`)

- 화면 코드는 고치지 않는다(`report.headline`을 그대로 그린다). 샘플 결론 기대값만 `전주 대비 매출 +23.3%, 순이익 +26.4% · 결정할 일 3건 — 발주 1 · 광고 축소 1 · 쿠팡 미납 1`로 바꾼다.

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·수정 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (새 파일 없음)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib`에서 react·next import 없음)
3. 결과에 따라 `phases/5-ux-polish/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `src/types/index.ts`의 `WeeklyReport`를 바꾸지 마라. 이유: `headline: string`은 그대로이고 화면·엑셀이 이 값을 그대로 쓴다.
- "이번 주 결정할 일은 없습니다"와 3줄 요약 ③ 문구를 바꾸지 마라. 이유: 이번 범위에서 바꾸지 않기로 정했다.
- `src/lib/report/`, `src/components/`, `src/app/`의 코드(테스트 제외)를 고치지 마라. 이유: 다음 step의 범위다. `src/app/report/page.test.tsx`의 결론 기대값만 예외다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 이 브랜치에서 고쳤고, 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라. 바꿀 수 있는 기대값은 위에 적은 결론과 ①·② 문구뿐이다.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
