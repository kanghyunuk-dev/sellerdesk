# Step 2: trend-chart

개요 화면의 3줄 요약·확인 필요 아래에 "주별 매출·순이익" 추세 차트를 둔다. 데이터는 step 0의 `model.trend`다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DESIGN.md`의 "차트 (6순위)", "애니메이션", "타이포그래피", "카드" 절
- `/docs/UX_GUIDE.md`의 "계층 구조", "접근성" 절
- `/docs/PRD.md`의 "화면"(`/` 개요) 행
- `/docs/ADR.md`의 의존성(`recharts`)
- `/docs/BROWSER_TESTING.md`의 S1-7
- `node_modules/next/dist/docs/app/guides/lazy-loading.md` (`next/dynamic`, `ssr: false`는 클라이언트 컴포넌트에서만)
- `node_modules/recharts/` (설치된 버전 3.11. `ComposedChart`, `Bar`, `Line`, `XAxis`, `YAxis`, `CartesianGrid`, `Legend`, `Tooltip`, `ResponsiveContainer`의 타입 정의를 `node_modules/recharts/types/`에서 확인한다)
- `/src/types/index.ts` (`TrendPoint`)
- `/src/lib/format.ts`와 테스트 (`formatKrw`, `formatShortDate`, `formatWeek`, `formatInt`)
- `/src/lib/metrics/period.ts` (`addDays`)
- `/src/app/page.tsx`와 테스트
- `/src/components/Card.tsx`
- 이전 step에서 만든 `/src/lib/metrics/trend.ts`

## 작업

테스트를 먼저 쓴 뒤 구현한다.

### 1. 세로축 표시 (`src/lib/format.ts`)

```ts
export function formatManwon(v: number | null | undefined): string
```

- 원을 만원 단위로 반올림해 `2,000만`, `-500만`처럼 쓴다. 0은 `0`. 계산할 수 없는 값은 `DASH`.
- 테스트: `20_000_000` → `2,000만`, `24_825_330` → `2,483만`, `-5_000_000` → `-500만`, `0` → `0`, `null` → `—`.

### 2. `TrendChart` (`src/components/TrendChart.tsx`)

```tsx
export function TrendChart({ points }: { points: TrendPoint[] }): JSX.Element
```

- `'use client'`. recharts `ComposedChart` 하나. 너비는 카드 폭에 맞추고 높이 240px.
- 매출: `Bar`(`revenue_krw`, 이름 "매출", 색 `#d4d4d4`). 순이익: `Line`(`profit_krw`, 이름 "순이익", 색 `#1d4ed8`, 점 표시). 순이익이 `null`인 주는 선을 잇지 않는다.
- 격자는 가로선만(`#e5e5e5`). 범례는 위쪽.
- 가로축: `week_start`를 `formatShortDate`(`11/23`). 세로축: `formatManwon`. 음수도 보인다.
- 툴팁: 주를 `formatWeek({ start: week_start, end: addDays(week_start, 6) })`(`11/23~11/29`)로, 매출·순이익을 `formatKrw`로(순이익 `null`은 "—"). 숫자는 `tabular-nums`.
- 애니메이션을 끈다(`isAnimationActive={false}`). DESIGN "애니메이션"은 색 전환만 허용한다.
- 같은 값을 `sr-only` 표로 함께 둔다: `<caption>` "주별 매출·순이익", 열 머리 주·매출·순이익, 행마다 `formatWeek(...)`, `formatKrw(revenue_krw)`, `formatKrw(profit_krw)`. 차트 SVG는 화면 읽기 프로그램이 읽기 어렵다.

### 3. 개요에 붙이기 (`src/app/page.tsx`)

- `TrendChart`를 `next/dynamic`으로 `ssr: false`로 불러온다(DESIGN: recharts는 브라우저에서만). 불러오는 동안은 같은 높이(240px)의 빈 자리를 둔다.
- 자리: 완성된 주가 있는 경우의 3줄 요약·확인 필요 2열 아래에 `Card`(제목 "주별 매출·순이익")로 둔다.
- `model.trend`가 비면 카드를 그리지 않는다. 완성된 주가 없을 때(빈 상태와 확인 필요 카드만 보이는 경우)도 그리지 않는다.

### 4. 테스트

`src/components/TrendChart.test.tsx` (`// @vitest-environment jsdom`):
- 숨은 표: caption "주별 매출·순이익", 행 수가 `points` 수와 같고, 첫 행이 `9/7~9/13`, 매출·순이익 금액(`formatKrw`). 순이익 `null`인 주는 "—"
- jsdom은 레이아웃 크기가 0이라 recharts가 SVG를 그리지 않을 수 있다. SVG 안의 막대·선 개수는 확인하지 않는다. `ResizeObserver`가 필요하면 테스트에서 대역을 둔다.

`src/app/page.test.tsx`:
- 샘플이면 "주별 매출·순이익" 카드가 있다. 테스트에서는 `vi.mock`으로 `TrendChart`(또는 `next/dynamic`)를 가벼운 대역으로 바꿔도 된다. 대역이 받은 `points`가 `model.trend`와 같은지 확인한다
- 완성된 주가 없으면(`report: null`, `trend: []`) 카드가 없다

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·새 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/components/TrendChart.tsx`)
   - ADR 기술 스택을 벗어나지 않았는가? (`recharts`는 이미 설치돼 있다. 다른 차트 패키지를 더하지 않는다)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (계산은 `lib`, 컴포넌트는 `model.trend`를 그리기만 한다. 날짜는 `period.ts`)
3. 결과에 따라 `phases/10-trend-settlement/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 패키지를 설치하거나 `package.json`을 고치지 마라. 이유: `recharts`는 이미 의존성에 있다(ADR).
- recharts를 서버 렌더링 경로에서 import하지 마라(`page.tsx`에서 정적 import 금지). 이유: DESIGN "recharts는 브라우저에서만"이고 첫 화면 번들이 커진다.
- 차트 애니메이션을 켜 두지 마라. 이유: DESIGN "애니메이션"은 색 전환만 허용한다.
- 차트 안에서 매출·순이익을 다시 계산하거나 합치지 마라. 이유: 숫자는 `lib` 계산 결과(`model.trend`)만 그린다.
- 개요의 다른 카드(KPI, 3줄 요약, 확인 필요, 경고, 빈 상태)의 순서·문구를 바꾸지 마라. 이유: BROWSER_TESTING S1이 이 순서로 확인한다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 이 브랜치에서 고쳤고, 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
