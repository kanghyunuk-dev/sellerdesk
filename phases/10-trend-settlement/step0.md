# Step 0: trend-lib

개요 화면 추세 차트에 쓸 주별 매출·순이익(`model.trend`)을 계산한다. 지금 `computeDashboard`는 `trend: []`를 돌려준다. 화면은 step 2에서 만든다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "계산 규칙" 표의 "KPI 합계", "주간 리포트", "추세 (6순위)" 행
- `/docs/ARCHITECTURE.md`의 "타입"(`DashboardModel.trend`), "모듈 경계"(lib/metrics) 절
- `/src/types/index.ts` (`TrendPoint`, `DateRange`, `Dataset`)
- `/src/lib/metrics/dashboard.ts`와 테스트 (`computeDashboard`, `findBaseDate`, `hasWeeklyData`, `computeReport`)
- `/src/lib/metrics/sku.ts` (`computeSkuRows`, `computeKpis`)
- `/src/lib/metrics/period.ts` (`compareDates`, `previousWeek` 등)
- `/src/lib/sample/generate.ts` (샘플은 2026-09-01(화)부터 90일, 기준일 2026-11-29)

## 작업

테스트를 먼저 쓴 뒤 구현한다.

### 1. `computeTrend` (`src/lib/metrics/trend.ts`)

```ts
export function computeTrend(ds: Dataset, lastWeek: DateRange, fx: number): TrendPoint[]
```

DATA_SPEC "추세 (6순위)" 행을 따른다.

- `lastWeek`(직전 완성 주)부터 `previousWeek`로 거슬러 올라가며 최대 12주. 결과는 오래된 주부터(마지막 원소가 `lastWeek`).
- 판매·광고 데이터의 첫날(`amazon_sales`와 `amazon_ads`의 `date` 중 가장 이른 날)보다 월요일(`start`)이 앞선 주는 넣지 않는다. 거슬러 올라가다 그런 주를 만나면 멈춘다. `lastWeek` 자신이 그런 주면 빈 배열이다.
- 주마다 `computeKpis(computeSkuRows(ds, week, fx))`의 `revenue_krw`, `profit_krw`를 쓴다. 그래서 마지막 원소는 주간 리포트의 `current`와 같은 값이다. 판매·광고 행이 없는 주는 이 계산으로 매출 0, 순이익 `null`이 된다(따로 처리하지 않는다).
- `week_start`는 그 주의 월요일(`YYYY-MM-DD`).
- 날짜 계산은 `period.ts` 헬퍼로만 한다(`new Date('YYYY-MM-DD')` 금지).

### 2. `computeDashboard`에 연결 (`src/lib/metrics/dashboard.ts`)

- `trend: report === null ? [] : computeTrend(ds, report.week, settings.fx_krw_per_usd)`.

### 3. 테스트

`src/lib/metrics/trend.test.ts`:
- 샘플(`generateSample()`, 기본 설정)과 직전 완성 주 2026-11-23~11-29 → 12개, `week_start`가 `2026-09-07`부터 `2026-11-23`까지 7일 간격. 2026-08-31 주(데이터가 화요일부터라 일부만 있음)는 없다
- 마지막 원소의 `revenue_krw`·`profit_krw`가 `computeDashboard(sample, DEFAULT_SETTINGS).report.current`와 같다
- 데이터가 13주 이상이면 12개만, 3주뿐이면 3개
- 첫날이 수요일인 데이터 → 그 주는 빠지고 다음 주부터
- 중간 한 주에 판매·광고 행이 없으면 그 주는 `revenue_krw: 0`, `profit_krw: null`이고 앞뒤 주는 그대로 있다
- 상품 마스터가 없으면 `profit_krw`가 모두 `null`이고 `revenue_krw`는 계산된다
- 환율을 바꾸면 아마존 매출이 그만큼 바뀐다(예: 같은 데이터, 환율 1,400 → 2,800에서 쿠팡이 없는 주의 매출이 2배)

`src/lib/metrics/dashboard.test.ts`:
- 샘플의 `model.trend`가 12개이고 마지막이 `report.current`와 같다
- `report`가 `null`인 데이터(예: 상품 마스터만)면 `model.trend`가 `[]`

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·새 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/lib/metrics/`에 파일 추가)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`lib`에 react·next import 없음, 날짜는 `period.ts`, KRW 환산은 `toKrw`를 쓰는 기존 함수로만)
3. 결과에 따라 `phases/10-trend-settlement/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 매출·순이익을 새로 계산하는 식을 만들지 마라. `computeSkuRows`와 `computeKpis`를 그대로 써라. 이유: 차트의 마지막 주가 KPI 카드와 1원이라도 다르면 안 된다.
- `TrendPoint` 타입이나 `DashboardModel` 모양을 바꾸지 마라. 이유: ARCHITECTURE의 타입 약속이다.
- 데이터가 없는 주를 건너뛰거나 0으로 채우는 별도 처리를 하지 마라. 이유: DATA_SPEC은 연속한 주를 두고, 행이 없는 주는 기존 계산대로 매출 0·순이익 `null`이다.
- 화면 코드(`src/app/`, `src/components/`)를 이 step에서 고치지 마라. 이유: step 2의 범위다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 이 브랜치에서 고쳤고, 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
