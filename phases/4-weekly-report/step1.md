# Step 1: report-page

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/AGENTS.md`
- `/docs/PRD.md` (화면 `/report`, F3, 성공 기준 "주간 리포트 엑셀을 1번 클릭으로 받는다")
- `/docs/DESIGN.md` (버튼, 표, 배지, 페이지 머리, KPI 카드의 증감 색 규칙, 경고와 빈 상태)
- `/src/types/index.ts` (`WeeklyReport`, `DecisionItem`)
- `/src/lib/report/decisions.ts`, `/src/lib/report/workbook.ts` (이전 step)
- `/src/components/`의 `Card`, `Badge`, `PageHeader`(`periodSubtitle`), `WarningBox`, `EmptyState`, `SkuTable`, `TermTooltip`(`TERM_TIPS`), `ActionList`(행 링크 스타일), `KpiCard`(증감 표시 규칙), `Sidebar`
- `/src/app/sku/page.tsx`와 테스트 (페이지 작성 방식)
- `/src/lib/format.ts`

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

테스트를 먼저 쓴다(jsdom). 문장과 숫자는 `model`과 `lib/report`에서 가져와 표시만 한다.

### `src/components/ExcelDownloadButton.tsx` (`'use client'`)

```ts
export function ExcelDownloadButton(props: { report: WeeklyReport }): JSX.Element;
```

- Primary 버튼 `엑셀 다운로드`. 누르면 `toWorkbook(report)` → `Blob`(type `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`) → `URL.createObjectURL` → 임시 `<a download>` 클릭 → `URL.revokeObjectURL`.
- 파일 이름: `SellerDesk_주간리포트_${report.week.start}.xlsx`
- 만드는 동안 버튼을 `disabled`로 두고 문구를 `만드는 중…`으로 바꾼다. 실패하면 버튼 옆에 `text-sm text-red-600`으로 `엑셀 파일을 만들지 못했습니다`.
- AI 코멘트 인자는 5순위 phase에서 더한다.

### `src/components/DecisionList.tsx` (`'use client'`)

```ts
export function DecisionList(props: { items: DecisionItem[] }): JSX.Element;
```

- `ActionList`와 같은 행 스타일: 배지 · 상품명(없으면 SKU)과 SKU(보조 색) · `text` · 오른쪽 `근거 →`. 행 전체가 `next/link`의 `href` 링크.
- 배지: `reorder` → `발주`(warning), `ad_cut` → `광고 축소`(negative), `overdue` → `쿠팡 미납`(negative).
- 비어 있으면 `이번 주 결정할 일은 없습니다`.

### `src/components/KpiCompareTable.tsx` (`'use client'`)

```ts
export function KpiCompareTable(props: { report: WeeklyReport }): JSX.Element;
```

- 열: 지표 / `지난주 ${formatWeek(week)}` / `전주 ${formatWeek(prev_week)}` / 증감
- 행: 매출, 순이익(환불 제외)(`TermTooltip`, `TERM_TIPS.profit`), 마진율, 광고비. 값은 `formatKrw`·`formatPercent`.
- 전주 칸: `previous`가 `null`이면 `text-neutral-400`으로 `전주 데이터 없음`.
- 증감 칸: `formatChangeRate`(마진율 `formatPointChange`). 색은 `KpiCard`와 같은 규칙(좋아지면 `text-emerald-700`, 나빠지면 `text-red-600`, 광고비는 감소가 좋아진 것, `null`이면 `text-neutral-400` `—`). 표시값이 0(`+0.0%`, `+0.0%p`)이면 반올림 전 값의 부호와 관계없이 `text-neutral-500`이다(`KpiCard`가 표시값 기준으로 색을 정하는 것과 같다). 테스트: 변화율 `0.0004` → `+0.0%`, `text-neutral-500`.

### `src/app/report/page.tsx` (`'use client'`)

- `ready`가 아니면 `불러오는 중…`.
- `PageHeader`: 제목 `주간 리포트`, 부제 `periodSubtitle(model)`, 오른쪽에 리포트가 있을 때만 `ExcelDownloadButton`.
- `WarningBox`.
- `report`가 `null`이면 `EmptyState`(`완성된 주가 없습니다`, 개요와 같은 설명).
- 리포트가 있으면 위에서부터 (`space-y-6`):
  1. `Card` 제목 `결론`: `report.headline`(`text-base font-semibold text-neutral-900`)
  2. `Card` 제목 `① 3줄 요약`: `model.summary` 번호 목록
  3. `Card` 제목 `② 결정할 일`(`count` = 항목 수): `DecisionList`(`decisionItems(report)`)
  4. `Card` 제목 `③ KPI (전주 대비)`: `KpiCompareTable`
  5. `Card` 제목 `④ SKU 상세`: `SkuTable`(`rows = report.sku_rows`, `totals = report.current`, 강조 없음)
- AI 코멘트(5순위), 메신저용 글(6순위)은 그 phase에서 더한다.

### 사이드바 메뉴

`Sidebar.tsx`의 메뉴 배열에 `{ href: '/report', label: '주간 리포트' }`를 '재고·발주' 다음에 더하고, `Sidebar.test.tsx`에 확인을 더한다.

### 테스트 (반드시 포함)

- ExcelDownloadButton: `vi.mock('@/lib/report/workbook')`, `URL.createObjectURL`·`URL.revokeObjectURL` mock. 클릭하면 `toWorkbook`이 `report`로 불리고, 만든 `<a>`의 `download`가 `SellerDesk_주간리포트_2026-11-23.xlsx`. 실패하면 오류 문구.
- DecisionList: 배지 세 종류, 링크 `href`, 빈 상태
- KpiCompareTable: 전주 있음/없음, 증감 색(광고비 반대)
- `src/app/report/page.test.tsx`: 실제 샘플 모델로 섹션 제목이 `결론` → `① 3줄 요약` → `② 결정할 일` → `③ KPI (전주 대비)` → `④ SKU 상세` 순서, headline 문장, 결정할 일 3건과 각 `href`, 엑셀 버튼, 불러오는 중, `report = null`이면 빈 상태이고 엑셀 버튼 없음

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 새 테스트 포함 전체 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가?
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (컴포넌트에서 계산하지 않는다, 텍스트로만 렌더링)
3. 결과에 따라 `phases/4-weekly-report/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 결론·요약·결정할 일 문장을 컴포넌트에서 만들지 마라. 이유: 화면과 엑셀이 같은 문장이어야 한다(PRD F3). `report.headline`, `model.summary`, `decisionItems`를 쓴다.
- 증감을 컴포넌트에서 계산하지 마라. 이유: `report.change`에 있다 (AGENTS.md CRITICAL).
- AI 코멘트 버튼, 메신저용 글, `/api` 라우트를 만들지 마라. 이유: 5·6순위 기능이다.
- `/data` 메뉴를 더하지 마라. 이유: 데이터 화면은 4순위 phase에서 만든다.
- 기존 테스트를 깨뜨리지 마라
