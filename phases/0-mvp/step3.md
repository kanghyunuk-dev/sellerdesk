# Step 3: metrics-profit

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/CLAUDE.md`
- `/docs/ARCHITECTURE.md` (타입 `SkuRow`·`SettlementSummaryRow`, lib/metrics·lib/format 시그니처)
- `/docs/DATA_SPEC.md` (데이터 규칙, 계산 규칙, 경계값, **예시**)
- `/docs/ADR.md`
- 이전 산출물: `/src/types/index.ts`, `/src/lib/metrics/period.ts`, `/src/lib/import/columns.ts`, `/src/lib/import/apply.ts`(`emptyDataset`), `/src/lib/sample/generate.ts`

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

기간·환율·설정·표시 형식과 SKU별 이익·광고·정산 계산을 만든다. 모두 순수 함수이고 테스트를 먼저 쓴다. 0으로 나누면 `null`이다. SKU 키 집계는 `Map`으로 한다.

1. **`src/lib/metrics/period.ts`에 추가**
   - `baseDate(ds): string | null` — `amazon_sales`·`amazon_ads`의 가장 늦은 날짜. 둘 다 비면 `null`.
   - `lastCompletedWeek(base): DateRange` — 기준일이 일요일이면 그 주, 아니면 그 앞 주(월~일).
   - `previousWeek(r): DateRange`, `inRange(date, r): boolean`(양 끝 포함).
   - `periodRange(period, ds): DateRange | null` — `last_week` / `last_4_weeks`(직전 완성 주로 끝나는 28일) / `all`(가장 이른 판매·광고 날짜 ~ 기준일). 기준일이 없으면 `null`.
2. **`src/lib/metrics/fx.ts`** — `toKrw(usd, fxKrwPerUsd): number` (`Math.round`로 원 단위).
3. **`src/lib/metrics/settings.ts`** — `DEFAULT_SETTINGS`(1400, 14, 60), `SETTINGS_LIMITS`, `validateSettings(s): string | null`(범위 밖이면 한국어 사유, 예: "환율은 500~3,000 사이여야 합니다").
4. **`src/lib/format.ts`** — `formatKrw`, `formatUsd`, `formatPct`, `formatDays`, `formatQty`, `formatDelta(current, previous)`, `formatPpDelta(current, previous)`. 형식은 DATA_SPEC "표시". `null`·`NaN`은 `"—"`. `formatDelta`: 변화율 `"+12.3%"`/`"−5.0%"`, `previous`가 `null`이면 `"전주 데이터 없음"`, `previous`가 0이면 `"—"`. `formatPpDelta`: 마진율처럼 비율끼리의 차이를 `"+1.2%p"`로.
5. **`src/lib/metrics/ads.ts`**
   - `adMetrics(ds, range): Map<string, { ad_spend_usd; ad_sales_usd; acos; roas; tacos }>` — TACoS의 분모는 그 SKU의 아마존 판매액.
   - `adStatus({ ad_spend_usd, ad_sales_usd, acos, break_even_acos }): SkuRow['ad_status']` — DATA_SPEC "경계값" 표 그대로.
6. **`src/lib/metrics/profit.ts`** (`ads.ts`를 import한다. 반대 방향 금지)
   - `feeRates(settlement): Map<string, number>` — DATA_SPEC "실제 수수료율".
   - `skuProfit(ds, settings, range): Map<string, …>` — SKU별 아마존 판매 수량·판매액·수수료·`fee_source`·광고비, 아마존·쿠팡 매출(KRW)과 이익, 순이익, 마진율, 손익분기 ACoS. DATA_SPEC 계산 규칙과 결측값 규칙(운송비 빈 값 0, 공장 단가 빈 값 `null` 등) 그대로.
   - `skuRows(ds, settings, range): SkuRow[]` — 상품 마스터의 SKU와 기간 안에 활동(판매·광고·쿠팡 입고)이 있는 SKU의 합집합. `skuProfit` + `adMetrics` + `adStatus`를 합쳐 매출 큰 순으로 정렬. 상품 마스터에 없으면 `name: null`.
   - `settlementSummary(settlement): SettlementSummaryRow[]` — `settlement_id`별 합계, 기간 끝(`end`)이 늦은 순.

**테스트**
- **DATA_SPEC "예시"를 fixture로**: 수수료 $649.85, 손익분기 ACoS ≈ 0.4605, 아마존 이익 868,810원, 마진율 ≈ 0.3104, ACoS 0.5 → `'loss'`, TACoS ≈ 0.15. (`toBeCloseTo` 사용)
- 실제 수수료율: 정산이 있는 SKU는 `fee_source: 'actual'`이고 비율이 −(referral+fba)/sales. 정산 `sales` 합계가 0이면 추정으로 돌아감.
- 결측: 공장 단가 `null` → 이익·마진 `null`, 추정에 필요한 값 `null` → 수수료 `null`, 상품 마스터에 없는 SKU.
- DATA_SPEC "경계값" 표의 광고 관련 행 전부(`it.each`).
- 쿠팡: 기간 안에 `received_date`가 있는 행만, 미입고 행 제외.
- SKU가 `"__proto__"`, `"constructor"`여도 결과가 맞다.
- period: 기준일이 일요일/수요일일 때의 `lastCompletedWeek`, 세 가지 `periodRange`, 데이터 없음 → `null`.
- `toKrw` 반올림, `validateSettings` 경계, `format*`의 `null`과 부호.

## Acceptance Criteria

```bash
npm run lint
npm run build
npm run test
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가?
   - ADR 기술 스택을 벗어나지 않았는가?
   - CLAUDE.md CRITICAL 규칙을 위반하지 않았는가? (`toKrw`로만 환산, period 헬퍼로만 날짜 계산, `Map`, 0으로 나누면 `null`)
3. 결과에 따라 `phases/0-mvp/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 재고·발주·쿠팡 미납·확인 필요·대시보드·주간 리포트를 만들지 마라. 이유: step 4의 범위다.
- 반품·보관료·장려금·정산 기간 맞추기·캠페인별 배분을 계산하지 마라. 이유: DATA_SPEC이 정한 MVP 단순화다.
- 금액에 `toFixed`로 만든 문자열을 계산에 쓰지 마라. 이유: 계산은 숫자로 하고 표시만 `format`에서 한다.
- 기존 테스트를 깨뜨리지 마라
