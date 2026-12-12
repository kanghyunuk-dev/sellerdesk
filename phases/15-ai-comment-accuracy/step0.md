# Step 0: trend-channels

주별 추세(`model.trend`)의 각 주에 아마존 매출과 쿠팡 매출을 나눠 담는다. AI가 쿠팡 매출이 입고된 주에만 잡혀 오르내리는 흐름을 볼 수 있게 하기 위해서다. 추세 차트는 바꾸지 않는다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/ARCHITECTURE.md`의 "타입" `DashboardModel`(`trend`의 새 모양)
- `/docs/DATA_SPEC.md`의 "AI 코멘트 (5순위)" > "AI 입력"의 `trend` 항목(이 값을 쓰는 곳과 이유)
- `/src/types/index.ts`의 `TrendPoint`, `Kpis`
- `/src/lib/metrics/trend.ts`와 `trend.test.ts`
- `/src/lib/metrics/sku.ts`의 `computeKpis`, `computeSkuRows`
- `TrendPoint`를 만드는 테스트 픽스처: `src/components/TrendChart.test.tsx`, `src/lib/metrics/dashboard.test.ts`, `src/lib/report/ai.test.ts` 등(`week_start`로 검색)

## 작업

### 1. 타입 (`src/types/index.ts`)

```ts
export interface TrendPoint {
  week_start: string;
  revenue_krw: number;
  amazon_revenue_krw: number;
  coupang_revenue_krw: number;
  profit_krw: number | null;
}
```

### 2. `computeTrend` (`src/lib/metrics/trend.ts`)

이미 주마다 부르는 `computeKpis(computeSkuRows(ds, week, fx))`의 `amazon_revenue_krw`, `coupang_revenue_krw`를 그대로 담는다. 주를 고르는 규칙(최근 12주, 데이터 첫날 이전 주는 넣지 않음, 오래된 주부터)은 그대로 둔다.

테스트를 먼저 쓴다(`trend.test.ts`).
- 샘플(`computeDashboard(generateSample(), DEFAULT_SETTINGS).trend` 또는 같은 인자로 `computeTrend`)의 마지막 주(`2026-11-23`)는 `amazon_revenue_krw` 20116530, `coupang_revenue_krw` 4708800이고, 그 앞 주(`2026-11-16`)는 `coupang_revenue_krw` 0, `amazon_revenue_krw` 20134646이다.
- 샘플의 모든 주에서 `amazon_revenue_krw + coupang_revenue_krw === revenue_krw`다.
- 위 기대값은 지금 샘플로 계산한 값이다. 실제 결과와 다르면 기대값을 고치기 전에 규칙대로 구현했는지 먼저 확인하라.

### 3. 픽스처

`TrendPoint`를 직접 만드는 테스트 픽스처에 두 필드를 더한다. 차트(`TrendChart`)와 화면 코드는 고치지 마라.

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
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib/**`에서 react·next import 금지, 계산은 lib 순수 함수)
3. 결과에 따라 `phases/15-ai-comment-accuracy/index.json`의 step 0을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `TrendChart`와 개요 화면에 채널 매출을 그리지 마라. 이유: 이번 변경은 AI 입력용이고 화면 설계(DESIGN.md)는 그대로다.
- `toAiInput`, 라우트, `services/gemini`는 고치지 마라. 이유: step 1·3의 범위다.
- 매출을 다시 계산하는 새 함수를 만들지 마라. 이유: `computeKpis`의 값을 그대로 써야 KPI 표와 같은 숫자가 된다.
- 기존 테스트를 지우거나 약하게 만들지 마라.
