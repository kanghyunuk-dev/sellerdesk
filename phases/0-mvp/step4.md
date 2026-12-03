# Step 4: metrics-ops

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/CLAUDE.md`
- `/docs/ARCHITECTURE.md` (타입 `ReorderRow`·`OverdueRow`·`ActionItem`·`WeeklyReport`·`DashboardModel`, lib/metrics·lib/report 시그니처)
- `/docs/DATA_SPEC.md` (계산 규칙: 수요·재고·발주·미납·확인 필요·주간 리포트·3줄 요약·추세·경고, 경계값, 예시)
- `/docs/PRD.md` (해시 링크 형식)
- 이전 산출물: `/src/types/index.ts`, `/src/lib/metrics/*.ts`(period, fx, settings, ads, profit), `/src/lib/format.ts`, `/src/lib/import/apply.ts`(`dateRangeOf`), `/src/lib/sample/generate.ts`(`SAMPLE_SCENARIO`)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

재고·발주·쿠팡 미납·확인 필요 목록·주간 리포트와, 화면이 부르는 유일한 진입점 `computeDashboard`를 만든다. 모두 순수 함수이고 테스트를 먼저 쓴다.

1. **`src/lib/metrics/inventory.ts`**
   - `dailyDemand(ds, base): Map<string, number>` — DATA_SPEC "일평균 수요". 판매 데이터가 없으면 빈 `Map`.
   - `currentStock(ds): Map<string, number>` — DATA_SPEC "재고".
   - `reorderSuggestions(ds, settings, base): ReorderRow[]` — 상품 마스터와 재고에 있는 SKU. 소진 예상일, 기준 일수(리드타임 + 안전재고), 추천 수량(= max(⌈수요 × (리드타임 + 목표 보유일) − 재고⌉, MOQ), 계산값 ≤ 0이면 `null`), 상태와 정렬은 DATA_SPEC 그대로.
2. **`src/lib/metrics/coupang.ts`** — `overduePOs(ds, base): OverdueRow[]` (지연 일수 큰 순).
3. **`src/lib/metrics/actions.ts`** — `buildActionItems(reorder, skuRows, overdue): ActionItem[]`
   - 순서: `stockout` > `stockout_risk`(소진 빠른 순) > `ad_loss`(`ad_status`가 `loss`·`no_ad_sales`·`pre_ad_loss`) > `coupang_overdue`.
   - `title`·`detail`은 근거가 드러나는 한국어 한 줄. 예: title "품절 위험 · LAM-100", detail "소진 예상 12일 < 리드타임 45일 + 안전재고 14일" / "ACoS 62.0% > 손익분기 46.1%" / "미납 120개 · 예정일 5일 지남". 숫자는 `lib/format`으로.
   - `href`: 재고 `/inventory#sku-<encodeURIComponent(sku)>`, 광고 `/sku#sku-<…>`, 미납 `/inventory#po-<encodeURIComponent(po_id)>`.
4. **`src/lib/report/weekly.ts`**
   - `buildWeeklyReport(ds, settings): WeeklyReport | null` — 기준일이 없으면 `null`. `week` = 직전 완성 주, `prev_week` = 그 전 주. `current`·`previous` KPI(DATA_SPEC "KPI 합계", 전 주에 판매·광고 데이터가 없으면 `previous = null`). `sku_rows` = 그 주의 `skuRows`, `ad_loss` = 그중 광고 손실 상태, `reorder` = `stockout`·`risk` 행, `overdue`.
   - `ruleSummary(report): string[]` — 정확히 3줄. DATA_SPEC "3줄 요약". 예:
     - "매출 2,798,600원(+12.3%), 순이익 868,810원 · 마진율 31.0%"
     - "발주 필요 2개 SKU — 가장 급한 LAM-100은 12일 뒤 소진(리드타임 45일)" / "지금 발주가 급한 SKU는 없습니다"
     - "광고 손실 1개 SKU, 쿠팡 미납 1건" / "광고 손실과 쿠팡 미납은 없습니다"
5. **`src/lib/metrics/dashboard.ts`** — `computeDashboard(ds, settings, period): DashboardModel`
   - `base_date`, `range = periodRange(period)`, `report`, `summary = report ? ruleSummary(report) : []`, `trend`(DATA_SPEC "추세"), `sku_rows`(선택 기간), `settlement`, `reorder`, `overdue`, `actions`(광고 손실은 `report.sku_rows` 기준), `warnings`(DATA_SPEC "경고" 2종, SKU 목록은 최대 5개 + "외 n개"), `coverage`(종류별 행 수와 `dateRangeOf`).
   - 데이터가 하나도 없어도 예외 없이 빈 모델을 돌려준다.

**테스트**
- DATA_SPEC "예시"의 발주 수치(소진 50일 < 59일 → `risk`, MOQ 500 → 550, MOQ 1,000 → 1,000)와 "경계값" 표의 재고 관련 행 전부(`it.each`).
- 수요: 데이터가 28일보다 짧을 때 분모, 쿠팡 입고 포함. 재고: 위치별 최신 스냅샷 합.
- 미납: 예정일 당일은 미납 아님, 전량 입고는 미납 아님.
- 확인 필요 순서와 `href` 인코딩(SKU에 공백·`#`가 있어도 안전).
- `ruleSummary`: 전주 없음·발주 없음·손실 없음 문구.
- `computeDashboard(emptyDataset(), DEFAULT_SETTINGS, 'all')`이 예외 없이 빈 모델.
- **샘플 시나리오 테스트 `src/lib/sample/scenario.test.ts`**: `computeDashboard(generateSample(), DEFAULT_SETTINGS, 'all')`의 `actions`에 `stockout_risk`(SKU = `SAMPLE_SCENARIO.stock_risk_sku`), `ad_loss`(= `ad_loss_sku`), `coupang_overdue`(PO = `overdue_po_id`)가 각각 있고, `report`가 있고, `summary`가 3줄이다. 실패하면 계산이 아니라 `generate.ts`의 샘플 값을 고쳐 맞춘다.

## Acceptance Criteria

```bash
npm run lint
npm run build
npm run test
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`lib/report/weekly.ts`는 `lib/metrics/dashboard.ts`를 import하지 않는다)
   - ADR 기술 스택을 벗어나지 않았는가?
   - CLAUDE.md CRITICAL 규칙을 위반하지 않았는가?
3. 결과에 따라 `phases/0-mvp/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 공장에 이미 넣은 발주, 창고→FBA 보충, 박스 단위 반올림을 계산하지 마라. 이유: DATA_SPEC이 정한 MVP 단순화다(2차).
- 경고를 DATA_SPEC의 2종 밖으로 늘리지 마라. 이유: 오래된 재고·짧은 이력 경고 등은 2차 범위다.
- 화면 코드, 저장 코드, Markdown·엑셀 내보내기를 만들지 마라. 이유: step 5·8의 범위다.
- 기존 테스트를 깨뜨리지 마라
