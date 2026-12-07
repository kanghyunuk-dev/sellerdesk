# Step 5: sample

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/AGENTS.md` (실제 회사·브랜드·상품명을 쓰지 않는다)
- `/docs/DATA_SPEC.md` (**샘플 데이터** 섹션, 표준 양식 6종)
- `/docs/ADR.md` (ADR-010)
- `/docs/ARCHITECTURE.md` (`lib/sample`, 테스트의 **샘플 시나리오**)
- `/src/types/index.ts`
- `/src/lib/metrics/dashboard.ts`, `/src/lib/metrics/settings.ts` (샘플을 검증할 때 쓴다)
- `/src/lib/metrics/sku.ts`, `/src/lib/metrics/reorder.ts` (경고 상황이 어떤 조건에서 생기는지)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

테스트(`src/lib/sample/generate.test.ts`)를 먼저 쓰고 `src/lib/sample/generate.ts`를 구현한다.

```ts
export const SAMPLE_END_DATE = '2026-11-29'; // 일요일
export function generateSample(): Dataset;
```

### 샘플 규칙 (DATA_SPEC)

- 가상 브랜드 1개, 상품 12개(4개 카테고리 × 3). 상품명은 아래 목록을 쓴다. SKU 코드는 카테고리 접두사를 붙여 직접 짓는다(예: `OF-LAM20`).
  - 사무: 코팅 시트 20매, 코팅 시트 100매, 라벨 스티커
  - 미술: 소프트 파스텔 24색, 소프트 파스텔 48색, 드로잉 페이퍼
  - 생활·유아: 세탁기 털 제거 볼, 아기옷 클립, 문손잡이 안전 커버
  - 반려: 발바닥 미끄럼 방지 패드, 펫 브러시, 배변봉투
- 판매가 $9.99~$29.99. 상품 마스터의 원가·리드타임·MOQ·수수료율·FBA 수수료는 12개 모두 채운다. 쿠팡에 납품하는 6개는 쿠팡 공급가와 쿠팡 운송비도 채운다.
- 기간: 2026-09-01 ~ `SAMPLE_END_DATE`(90일). 아마존 판매·광고는 날짜별 행.
- 쿠팡 발주·입고: 6개 SKU만. 입고된 발주는 `received_date`를 채운다.
- 정산: 2주 주기 `settlement_id`. `amount_type`별 행을 만들고 수수료(`referral_fee`, `fba_fee`)와 환불(`refund`)은 음수다.
- 재고: 가장 늦은 `snapshot_date`는 `SAMPLE_END_DATE`. 같은 SKU를 창고·FBA 두 행으로 나눠도 된다.
- 시드를 고정한 PRNG(예: mulberry32)를 이 파일 안에 만들어 쓴다. 몇 번을 불러도 완전히 같은 결과가 나와야 한다.

### 경고 상황 (기본 설정 `DEFAULT_SETTINGS` 기준, 직전 완성 주 2026-11-23 ~ 2026-11-29)

`computeDashboard(generateSample(), DEFAULT_SETTINGS)` 결과가 정확히 이렇게 되도록 수치를 정한다:

- 광고 손실(`ad_status = 'loss'`) SKU 정확히 1개: ACoS가 손익분기 ACoS를 넘는다(광고 매출은 0이 아니다)
- 품절 위험(`risk`) SKU 정확히 1개, 품절(`stockout`) 0개, 수요 없음(`no_demand`) 0개
- 쿠팡 미납 정확히 1건(예정일이 기준일보다 앞이고 입고 수량이 확정 수량보다 적다)
- 나머지 SKU는 광고 `ok`, 재고 `ok`이고 순이익이 양수다
- `warnings`는 빈 배열, `report.previous`는 `null`이 아니다

### 테스트 (반드시 포함)

- `generateSample()`을 두 번 부른 결과가 `toEqual`로 같다
- 상품 12개, SKU 중복 없음, 쿠팡 발주의 SKU는 6종
- 판매·광고 날짜의 최솟값 `2026-09-01`, 최댓값 `2026-11-29`. 모든 날짜가 `isValidDate`를 통과
- 모든 상품의 `unit_cost_krw`, `amazon_landing_cost_krw`, `lead_time_days`, `moq`, `amazon_referral_rate`, `amazon_fba_fee_usd`가 `null`이 아님
- 정산 수수료·환불 행은 음수
- 위 **경고 상황** 전부 (`base_date = '2026-11-29'`, `week = { start: '2026-11-23', end: '2026-11-29' }`, 광고 손실 1, risk 1, stockout 0, no_demand 0, 미납 1, `actions.length = 3`, `warnings = []`, `previous !== null`)

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # sample 테스트 포함 전체 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/lib/sample/`)
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙(실제 브랜드명 금지, 금액 접미사, 날짜 헬퍼)을 위반하지 않았는가?
3. 결과에 따라 `phases/1-metrics/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"` (경고 상황이 생기는 SKU 코드와 미납 PO id 포함)
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `Math.random()`, `Date.now()`, `new Date()`를 쓰지 마라. 이유: 샘플은 항상 같은 결과여야 하고, 날짜는 `period.ts` 헬퍼로만 계산한다.
- 실제 회사·브랜드·상품명(예: 실제 문구·반려용품 브랜드)을 쓰지 마라. 이유: AGENTS.md, ADR-010.
- `templateCsv`, `toCsv`를 만들지 마라. 이유: 빈 양식과 샘플 CSV 다운로드는 4순위 phase에서 만든다.
- 샘플에 맞추려고 `src/lib/metrics/`의 계산을 고치지 마라. 이유: 계산은 이전 step에서 DATA_SPEC대로 테스트로 고정했다. 샘플 수치를 바꿔서 맞춘다.
- 기존 테스트를 깨뜨리지 마라
