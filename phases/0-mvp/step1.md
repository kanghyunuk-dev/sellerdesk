# Step 1: domain-sample

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/CLAUDE.md`
- `/docs/ARCHITECTURE.md` (타입, lib/import·lib/sample·period 시그니처)
- `/docs/DATA_SPEC.md` (표준 양식 6종, 계산 규칙, 예시, 샘플 데이터)
- `/docs/ADR.md`
- step 0 산출물: `/package.json`, `/vitest.config.ts`, `/eslint.config.mjs`, `/tsconfig.json`

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

도메인 타입, 양식 정의, 기본 날짜 헬퍼, 시드 고정 샘플 생성기를 만든다. 모든 lib 파일은 테스트를 먼저 쓴다.

1. **`src/types/index.ts`**: ARCHITECTURE.md "타입"의 타입을 모두 정의한다.
   - 레코드 필드명은 DATA_SPEC 양식의 컬럼명과 같다(snake_case). 선택 컬럼(`?`)은 `T | null`.
   - `Dataset`의 키는 `FileKind`와 같다.
   - 타입만 둔다(함수·상수 금지).
2. **`src/lib/metrics/period.ts`** (기본 헬퍼만. 나머지는 step 3)
   - `isValidDate(s: string): boolean` — `YYYY-MM-DD` 형식이고 달력에 있는 날짜인가
   - `addDays(date, n): string`, `diffDays(a, b): number`(b − a), `dayOfWeek(date): number`(월=0 … 일=6), `weekStart(date): string`(그 주 월요일)
   - 문자열을 직접 나눠 `Date.UTC`로 계산한다. `new Date('YYYY-MM-DD')`, 로컬 시간 메서드(`getDate` 등) 금지.
   - 테스트: 월말·연말·윤년(2028-02-29), 2026-11-29 → 일요일(6), 2026-11-29의 주 시작 2026-11-23.
3. **`src/lib/import/columns.ts`**
   - `COLUMNS: Record<FileKind, ColumnSpec[]>` — DATA_SPEC 양식의 컬럼 순서·타입·필수 여부·enum 값을 그대로 옮긴다. 정산 `amount_usd`만 `allow_negative: true`.
   - `FILE_KINDS: FileKind[]`(표시 순서: products, amazon_sales, amazon_ads, amazon_settlement, inventory, coupang_po), `KIND_LABELS`(DATA_SPEC의 한글명).
   - 테스트: 컬럼 목록이 DATA_SPEC과 같다. 어떤 종류의 필수 컬럼 집합도 다른 종류의 컬럼에 모두 들어 있지 않다(종류 판별이 모호하지 않음).
4. **`src/lib/sample/generate.ts`**
   - `SAMPLE_END_DATE = '2026-11-29'`, `SAMPLE_SCENARIO = { ad_loss_sku, stock_risk_sku, overdue_po_id }`, `generateSample(seed = 42): Dataset`.
   - 파일 안에 작은 시드 PRNG(mulberry32 등)를 둔다. `Math.random`, `Date.now`, `new Date()` 금지.
   - DATA_SPEC "샘플 데이터"를 따른다: 가상 브랜드 1개(이름은 자유, 실제 브랜드명 금지), 4개 카테고리 × 3개, 판매가 $9.99~$29.99, 2026-09-01~2026-11-29(90일).
     - `amazon_sales`: SKU별 일 판매(요일·추세 변동). 판매 0인 날은 행을 생략해도 된다.
     - `amazon_ads`: 12개 중 8개 정도 SKU에 일별 광고(캠페인 1~2개).
     - `amazon_settlement`: 2주 주기 `settlement_id`, SKU별 `sales`(+), `referral_fee`·`fba_fee`(−), 가끔 `refund`(−), SKU 없는 `other`(−, 예: 월 이용료). 2~3개 SKU는 정산에서 뺀다(추정 수수료).
     - `inventory`: 매주 일요일 `warehouse`·`fba` 스냅샷. 마지막은 `SAMPLE_END_DATE`.
     - `coupang_po`: 쿠팡 납품 6개 SKU의 주간 발주. 대부분 전량 입고, `overdue_po_id` 1건은 `expected_date < SAMPLE_END_DATE`이고 `received_qty < confirmed_qty`, 최근 발주 일부는 예정일 전(미입고, `received_date = null`, `received_qty = 0`).
   - 마진은 대부분 20~45%로 현실적으로, 대부분 SKU는 정상 상태가 되게 한다.
   - 시나리오는 DATA_SPEC 공식으로 성립해야 한다(step 4의 시나리오 테스트가 `computeDashboard`로 다시 검증한다):
     - `ad_loss_sku`: 정산에서 뺀 SKU 중 하나(추정 수수료). 직전 완성 주(2026-11-23~29)의 ACoS > 손익분기 ACoS.
     - `stock_risk_sku`: 재고 > 0이고, 소진 예상일(최근 28일 일평균 수요 기준) < 리드타임 + 14일.
5. **`src/lib/sample/csv.ts`**
   - `toCsv(kind, rows): string` — 헤더는 `COLUMNS[kind]` 순서. `null`은 빈 칸. 쉼표·따옴표·줄바꿈이 있는 값은 따옴표로 감싸고 따옴표는 두 번. 숫자는 그대로(천 단위 쉼표 없음). 줄바꿈 `\n`. BOM은 넣지 않는다(다운로드할 때 붙인다).
   - `templateCsv(kind): string` — 헤더 한 줄.

**테스트 (`generate.test.ts`, `csv.test.ts` 등)**
- 같은 시드는 같은 결과(deep equal), 다른 시드는 다른 결과.
- 상품 12개, 카테고리 4개 × 3, 쿠팡 납품 SKU 6개, 판매 날짜 범위, 모든 레코드의 sku가 상품 마스터에 있음(정산 `other`의 `null` 제외), enum 값이 유효, 날짜가 `isValidDate`.
- 시나리오: `overdue_po_id` 조건, 그리고 `ad_loss_sku`·`stock_risk_sku`가 위 조건을 만족하는지 DATA_SPEC 공식으로 테스트 안에서 직접 계산해 확인한다.
- `toCsv`의 헤더·null·따옴표 처리, `templateCsv`.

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
   - CLAUDE.md CRITICAL 규칙을 위반하지 않았는가? (날짜 헬퍼, `Map`, lib에서 react 금지)
3. 결과에 따라 `phases/0-mvp/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"` (SAMPLE_SCENARIO의 SKU·PO 값과 생성된 파일 경로를 포함)
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- CSV 파싱·가져오기, 이익·광고·재고 계산 함수를 만들지 마라. 이유: step 2~4의 범위다. 테스트 안의 직접 계산은 허용한다.
- 샘플을 CSV 파일로 저장해 커밋하지 마라. 이유: 샘플은 브라우저에서 `generateSample()`로 바로 만든다.
- 실제 회사·브랜드·상품명을 쓰지 마라. 이유: 공개 포트폴리오이고, 실제 상표를 쓰면 오해를 부른다.
- 기존 테스트를 깨뜨리지 마라
