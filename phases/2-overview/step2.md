# Step 2: overview-page

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/AGENTS.md` (사용자 값은 텍스트로만 렌더링, `dangerouslySetInnerHTML` 금지, `null`은 "—")
- `/docs/PRD.md` (화면 `/` 개요, F1·F2, 상태별 화면, 성공 기준)
- `/docs/DESIGN.md` (카드, 배지, 페이지 머리, KPI 카드, 확인 필요 목록, 경고와 빈 상태, 레이아웃, 타이포그래피)
- `/src/types/index.ts` (`DashboardModel`, `WeeklyReport`, `ActionItem`, `KpiChange`)
- `/src/components/DataProvider.tsx`, `/src/components/AppShell.tsx`, `/src/components/Sidebar.tsx`
- `/src/lib/format.ts`
- `/src/lib/metrics/dashboard.ts`, `/src/lib/sample/generate.ts`, `/src/lib/metrics/settings.ts` (페이지 테스트에서 실제 샘플 모델을 만든다)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

컴포넌트마다 테스트를 먼저 쓴다(맨 위 `// @vitest-environment jsdom`). 파일 이름은 컴포넌트 이름과 같다(예: `src/components/Card.tsx`, `Card.test.tsx`). 다음 phase의 step 파일이 이 경로를 쓴다. 모든 컴포넌트는 `'use client'`이고, 값은 `model`에서 가져와 `lib/format.ts`로 표시만 한다. 나눗셈·합계·증감 같은 계산을 컴포넌트에서 하지 않는다(증감은 `report.change`에 있다).

### 공용 컴포넌트 (`src/components/`, 다음 phase에서도 쓴다)

- `Card({ title, count?, actions?, children })`: `rounded-md border border-neutral-200 bg-white p-4`. 제목은 `text-sm font-medium text-neutral-500`, `count`가 있으면 제목 옆 `rounded bg-neutral-100 px-1.5 text-xs tabular-nums`, `actions`는 제목 줄 오른쪽.
- `Badge({ tone, children })`: `rounded px-1.5 py-0.5 text-xs font-medium`. `tone`: `'negative'`(bg-red-50 text-red-700), `'warning'`(bg-orange-50 text-orange-700), `'positive'`(bg-emerald-50 text-emerald-700), `'neutral'`(bg-neutral-100 text-neutral-500).
- `PageHeader({ title, subtitle?, actions? })`: 왼쪽 제목(`text-xl font-semibold text-neutral-900`)과 부제(`text-sm text-neutral-500`), 오른쪽 `actions`.
  - 같은 파일에서 `periodSubtitle(model: DashboardModel): string | null`도 내보낸다. 기준일이 없으면 `null`. 있으면 `기준일 ${base_date} · 직전 완성 주 ${week.start} ~ ${week.end}`에, 리포트에 전주가 있으면 ` · 전주 ${formatWeek(report.prev_week)}와 비교`, 없으면 ` · 전주 데이터 없음`을 붙인다.
  - 예: `기준일 2026-11-29 · 직전 완성 주 2026-11-23 ~ 2026-11-29 · 전주 11/16~11/22와 비교`
- `WarningBox({ warnings })`: 비어 있으면 아무것도 그리지 않는다. 있으면 `rounded-md border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-sm text-orange-700`, 제목 `확인이 필요한 데이터`, 아래 목록.
- `EmptyState({ title, description, children? })`: 카드 안에 굵은 제목 한 줄 + 보조 색 설명 + `children`(링크 자리).

### 개요 전용 컴포넌트

- `KpiCard({ label, value, change, previousMissing, invert?, kind? })`:
  - 라벨(카드 제목 스타일) / 값(`text-2xl font-semibold tabular-nums text-neutral-900`) / 증감 한 줄(`text-xs`).
  - 증감 문구: 증가 `▲ 12.3% 전주 대비`, 감소 `▼ 4.5% 전주 대비`, 0이면 `0.0% 전주 대비`. 마진율(`kind='pp'`)은 `▲ 1.2%p 전주 대비`. 크기는 `formatPercent(Math.abs(change))`로 표시한다(마진율은 `%`를 `%p`로).
  - 색: 좋아지면 `text-emerald-700`, 나빠지면 `text-red-600`, 0이면 `text-neutral-500`. `invert`(광고비)면 감소가 좋아진 것이다.
  - `previousMissing`이면 `text-neutral-400`으로 `전주 데이터 없음`. `change`가 `null`(전주 0)이면 `—`.
- `ActionList({ items }: { items: ActionItem[] })`:
  - 한 행 = 배지 · 제목(`title`)과 SKU(보조 색) · 근거 한 줄(`detail`) · 오른쪽 `근거 →`. 행 전체가 `next/link`의 `href` 링크, `hover:bg-neutral-50 transition-colors`, 행 사이 `border-t border-neutral-100`.
  - 배지: `stockout` → `품절`(negative), `stockout_risk` → `품절 위험`(warning), `ad_loss` → `광고 손실`(negative), `coupang_overdue` → `쿠팡 미납`(negative).
  - 비어 있으면 `확인할 항목이 없습니다`.

### `src/app/page.tsx` (`'use client'`)

- `ready`가 아니면 `불러오는 중…`.
- `PageHeader`: 제목 `개요`, 부제 `periodSubtitle(model)`.
- `WarningBox`(`model.warnings`).
- `model.report`가 `null`이면 `EmptyState`(제목 `완성된 주가 없습니다`, 설명 `월요일부터 일요일까지 판매·광고 데이터가 있는 주가 있어야 계산합니다.`). 링크(데이터 화면으로)는 4순위 phase에서 더한다.
- 리포트가 있으면 DESIGN.md 레이아웃 A안:
  1. KPI 4개 그리드(`grid grid-cols-4 gap-4`): 매출(`current.revenue_krw`, `change.revenue_krw`), 순이익(`profit_krw`), 마진율(`margin`, `kind='pp'`, `change.margin_pp`), 광고비(`ad_spend_krw`, `invert`)
  2. 2열 그리드(`grid grid-cols-2 gap-4`): `Card` "3줄 요약"(`model.summary`를 번호 목록으로) / `Card` "확인 필요"(`count = actions.length`, `ActionList`)
  - 섹션 간격 `space-y-6`. 추세 차트는 6순위 phase에서 더한다.

### 테스트 (반드시 포함)

- 공용·개요 컴포넌트 각각의 렌더링과 빈 상태(`WarningBox` 빈 배열, `ActionList` 빈 배열, `KpiCard`의 증가·감소·invert·전주 없음·`%p`)
- `periodSubtitle`: 전주 있음/없음/기준일 없음
- `src/app/page.test.tsx`: `useData`를 mock하고 `computeDashboard(generateSample(), DEFAULT_SETTINGS)`로 만든 실제 모델을 넣는다.
  - KPI 라벨 4개, 3줄 요약 3줄, 확인 필요 3건과 각 링크의 `href`
  - `ready = false`이면 `불러오는 중…`
  - `report = null`인 모델이면 `완성된 주가 없습니다`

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
   - DESIGN.md 안티패턴이 없는가?
3. 결과에 따라 `phases/2-overview/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"` (만든 공용 컴포넌트 이름 포함)
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 컴포넌트에서 증감률, 합계, 비율을 계산하지 마라. 이유: 계산은 `lib`에서만 한다 (AGENTS.md CRITICAL). 표시에 필요한 `Math.abs`와 부호 판단만 허용한다.
- `dangerouslySetInnerHTML`을 쓰지 마라. 이유: 상품명 같은 사용자 값은 텍스트로만 렌더링한다 (AGENTS.md CRITICAL).
- 추세 차트, `recharts`를 쓰지 마라. 이유: 6순위 기능이다.
- 아직 없는 화면을 사이드바 메뉴에 더하지 마라. 확인 필요 행의 링크(`/sku#…`, `/inventory#…`)는 `model.actions`의 `href` 그대로 둔다. 이유: 메뉴는 화면을 만드는 phase에서 더하고, 링크 대상 화면은 다음 phase에서 생긴다.
- 기존 테스트를 깨뜨리지 마라
