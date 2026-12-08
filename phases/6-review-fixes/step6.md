# Step 6: channel-profit

순이익을 채널(아마존·쿠팡)별로 계산하고, 이익을 모르는 채널만 뺀다. 사용자가 정한 규칙이고 문서(`docs/DATA_SPEC.md`의 "SKU 합계", "KPI 합계", "쿠팡 매출·이익", "경고" 행, `docs/ARCHITECTURE.md`의 `SkuRow`)는 이 브랜치에서 이미 고쳤다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "계산" 표 전체(특히 "아마존 이익", "쿠팡 매출·이익", "SKU 합계", "KPI 합계")와 "경고 (`warnings`)" 행
- `/docs/ARCHITECTURE.md`의 `SkuRow`, `Kpis`
- `/src/types/index.ts`의 `SkuRow`, `Kpis`
- `/src/lib/metrics/sku.ts`(`computeSkuRow`, `computeCoupang`, `computeKpis`, `findMissingCostFields`), `/src/lib/metrics/sku.test.ts`
- `/src/lib/metrics/dashboard.ts`(`buildWarnings`), `/src/lib/metrics/dashboard.test.ts`

## 작업

테스트를 먼저 쓰고, 실패를 확인한 뒤 구현을 고친다.

### 1. `SkuRow`에 채널별 이익

- `src/types/index.ts`의 `SkuRow`에 `amazon_profit_krw: number | null`, `coupang_profit_krw: number | null`을 `ad_sales_usd` 다음, `profit_krw` 앞에 더한다.
- 값은 지금 `computeSkuRow` 안의 아마존 이익과 `computeCoupang`의 이익 그대로다(계산식은 바꾸지 않는다). 그 주 쿠팡 입고가 없으면 쿠팡 이익은 지금처럼 `0`, 아마존 판매가 없으면 아마존 이익은 지금처럼 `−toKrw(광고비)`다.

### 2. SKU 순이익과 마진율 (`computeSkuRow`)

지금은 한 채널이라도 이익이 `null`이면 SKU 순이익 전체가 `null`이다. 그래서 쿠팡 공급가만 비어도 이미 아는 아마존 이익까지 빠진다.

- 채널이 "활동했다": 아마존은 그 주 판매 수량·판매액·광고비 중 하나라도 0이 아님, 쿠팡은 그 주 입고 수량 > 0.
- `profit_krw`: 활동한 채널 중 이익이 `null`이 아닌 채널이 하나도 없으면 `null`. 아니면 `null`이 아닌 채널 이익의 합.
  - 예: 아마존 이익 500,000원, 쿠팡 공급가 없음(입고 있음) → `profit_krw` 500,000, `coupang_profit_krw` `null`
  - 예: 수수료가 비어 아마존 이익 `null`(판매 있음), 쿠팡 입고 없음 → `profit_krw` `null`(활동한 채널 중 계산한 채널 없음)
  - 예: 공장 단가가 비어 두 채널 모두 `null` → `null`
- `margin`: `profit_krw ÷ (이익이 null이 아닌 채널의 매출 합)`. 아마존 매출은 `amazon_profit_krw`가 `null`이 아닐 때, 쿠팡 매출은 `coupang_profit_krw`가 `null`이 아닐 때만 더한다. 0으로 나누거나 순이익이 `null`이면 `null`.
- `revenue_krw`, `coupang_revenue_krw`, ACoS, 손익분기 ACoS, 광고 상태는 바꾸지 않는다.

### 3. KPI 합계 (`computeKpis`)

- 순이익: `profit_krw`가 `null`이 아닌 SKU의 합(지금과 같음).
- 마진율 분모: SKU마다 "이익이 null이 아닌 채널의 매출"을 더한 값(위 2와 같은 기준). 지금은 순이익이 있는 SKU의 매출 전체를 더한다.

### 4. 경고 ② 문구 (`buildWarnings`)

- 수수료율·FBA 수수료만 빈 SKU(공장 단가는 있음): `<sku>: 수수료율·FBA 수수료 값이 비어 있어 아마존 순이익을 계산하지 않았습니다`.
- 공장 단가가 빈 경우(수수료도 비었으면 함께)는 지금 문장 그대로: `<sku>: 공장 단가[, 수수료율·FBA 수수료] 값이 비어 있어 순이익을 계산하지 않았습니다`.
- 쿠팡 공급가 문장은 그대로: `<sku>: 쿠팡 공급가가 비어 있어 쿠팡 입고 1,200개를 매출과 순이익에 넣지 않았습니다`(이제 계산과 맞다).

### 5. 테스트

- `sku.test.ts`: 위 2의 세 예, 쿠팡 이익만 아는 경우(수수료 없음 + 쿠팡 입고 있음 → 순이익 = 쿠팡 이익, 마진율 분모 = 쿠팡 매출), 공급가는 있는데 공장 단가가 빈 경우(쿠팡 매출은 있고 두 채널 이익 `null`). `computeKpis`: 한 채널만 빠진 SKU가 섞일 때 순이익 합과 마진율 분모.
- `dashboard.test.ts`: 수수료만 빈 SKU의 경고가 "아마존 순이익"으로 바뀐다.
- 바꿀 수 있는 기존 기대값:
  - 한 채널만 빠진 SKU의 `profit_krw`·`margin`과 KPI 순이익·마진율 기대값(새 규칙의 값으로)
  - 수수료만 빈 경고 문장
  - `SkuRow` 객체를 직접 만드는 테스트 fixture에는 두 필드를 더한다(예: `amazon_profit_krw`는 기존 `profit_krw`, `coupang_profit_krw`는 `0`). 그 밖의 기대값은 바꾸지 않는다.
- 샘플(모든 값이 있음)의 KPI·SKU 숫자는 바뀌지 않아야 한다. 바뀌면 규칙을 잘못 구현한 것이다.

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·추가 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md의 `SkuRow`(`amazon_profit_krw; coupang_profit_krw; profit_krw`)와 같은가?
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (계산은 lib 순수 함수, 0으로 나누면 `null`, KRW 환산은 `toKrw`)
3. 결과에 따라 `phases/6-review-fixes/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약(샘플 숫자 변화 여부 포함)"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `npm run dev`(`next dev`)를 실행하지 마라. 이유: 같은 폴더에서 이미 개발 서버가 돌고 있다.
- 채널 이익 계산식(수수료, 원가, `toKrw` 위치), 매출 합계, ACoS·손익분기 ACoS·광고 상태를 바꾸지 마라. 이유: 이번 변경은 SKU 순이익을 합치는 방법과 마진율 분모뿐이다.
- 화면 컴포넌트(`SkuTable` 등)와 엑셀(`src/lib/report/workbook.ts`)의 표시를 바꾸지 마라. 다음 step에서 한다. 단, 타입 변경 때문에 컴파일이 깨지는 테스트 fixture는 위 5대로 필드만 더한다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 고쳤고 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라. 바꿀 수 있는 것은 위 5에 적은 것뿐이다.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지). 이유: 이 브랜치는 이미 push되어 있다.
