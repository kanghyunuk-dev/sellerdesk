# Step 0: prev-sku-rows

주간 리포트에 전주 SKU 표(`prev_sku_rows`)를 더한다. 다음 step에서 AI 입력이 "전주보다 순이익이 많이 바뀐 SKU"를 고를 때 쓴다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/ARCHITECTURE.md`의 "타입"에 있는 `WeeklyReport`: `prev_sku_rows`가 추가됐다.
- `/docs/DATA_SPEC.md`의 "AI 코멘트 (5순위)" > "AI 입력"의 `movers`: 이 필드를 어디에 쓰는지.
- `/src/types/index.ts`의 `WeeklyReport`, `SkuRow`
- `/src/lib/metrics/dashboard.ts`의 `computeReport`: 전주 KPI를 구할 때 이미 `computeSkuRows(ds, prevWeek, fx)`를 부른다.
- `/src/lib/metrics/dashboard.test.ts`

## 작업

1. `src/types/index.ts`의 `WeeklyReport`에 `prev_sku_rows: SkuRow[]`를 `sku_rows` 다음에 더한다.
2. `computeReport`에서 전주 데이터가 있으면(`hasWeeklyData(ds, prevWeek)`) 전주 `computeSkuRows` 결과를 `prev_sku_rows`에 넣고, 같은 결과로 `previous`를 구한다(`computeSkuRows`를 두 번 부르지 마라). 전주 데이터가 없으면 `prev_sku_rows`는 `[]`, `previous`는 지금처럼 `null`이다.
3. `WeeklyReport`를 직접 만드는 테스트 fixture가 있으면 `prev_sku_rows: []`를 더해 타입 오류를 없앤다. fixture의 다른 값은 바꾸지 마라.

테스트를 먼저 쓴다(`dashboard.test.ts`).
- 샘플 데이터(`generateSample()`, `DEFAULT_SETTINGS`)의 리포트에서 `prev_sku_rows`가 `computeSkuRows(ds, report.prev_week, fx)`와 같다.
- `previous`는 `computeKpis(report.prev_sku_rows)`와 같다.
- 전주 판매·광고·쿠팡 입고가 없는 데이터에서는 `prev_sku_rows`가 `[]`이고 `previous`가 `null`이다.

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
3. 결과에 따라 `phases/14-ai-comment-quality/index.json`의 step 0을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `AiInput`, `toAiInput`, 라우트, 컴포넌트는 고치지 마라. 이유: 다음 step의 범위다.
- 이번 주 `sku_rows`, `current`, `change`, `headline`의 계산을 바꾸지 마라. 이유: 화면 숫자가 달라진다.
- 기존 테스트를 지우거나 약하게 만들지 마라.
