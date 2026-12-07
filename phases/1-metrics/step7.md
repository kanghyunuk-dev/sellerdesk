# Step 7: margin-rules

사용자가 정한 세 가지 규칙을 반영한다: 광고비만 있는 주의 아마존 이익, KPI 마진율의 분모, 1일 미만 소진 예상일 표시. `docs/DATA_SPEC.md`와 `docs/DESIGN.md`는 이미 새 규칙으로 고쳐져 있다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 새 규칙과 현재 코드를 파악하라:

- `/docs/DATA_SPEC.md` (계산 규칙의 `아마존 이익`, `KPI 합계`, `경고` 행)
- `/docs/DESIGN.md` (용어 표의 `마진율`)
- `/src/lib/metrics/sku.ts`, `/src/lib/metrics/sku.test.ts`
- `/src/lib/metrics/dashboard.ts`, `/src/lib/metrics/dashboard.test.ts`
- `/src/lib/format.ts`, `/src/lib/format.test.ts`
- `/src/lib/sample/generate.test.ts`

## 작업

각 항목은 테스트를 먼저 고치거나 더한 뒤 구현을 고친다.

### 1. 판매가 없는 주의 아마존 이익 (`src/lib/metrics/sku.ts`의 `computeSkuRows`)

새 규칙: 그 주 판매 수량과 판매액이 모두 0이면 수수료(0 × 수수료율 + 0 × FBA 수수료)와 원가(공장 단가 × 0)가 0이므로, 아마존 이익 = `−toKrw(광고비)`다. 상품 마스터 값이 비어 있거나 SKU가 상품 마스터에 없어도 같다. 광고비도 0이면 지금처럼 `0`이다.

- 판매 수량이나 판매액이 0보다 크면 지금 규칙 그대로다(수수료율·FBA 수수료·공장 단가 중 하나라도 비거나 상품 마스터에 없으면 `null`).
- SKU 순이익 = 아마존 이익 + 쿠팡 이익(하나라도 `null`이면 `null`)은 그대로다. 쿠팡 규칙은 바꾸지 않는다.
- `break_even_acos`, `acos`, `ad_status` 규칙은 바꾸지 않는다(판매액 0이면 손익분기 `null`, 광고 매출 0이면 `'loss'`).
- 테스트:
  - 상품 마스터의 공장 단가·수수료율·FBA 수수료가 모두 비고, 그 주 판매 없이 광고비 $300(광고 매출 0) → `profit_krw = -420_000`, `margin = null`(매출 0), `ad_status = 'loss'`
  - 상품 마스터에 없는 SKU, 판매 없이 광고비 $5 → `name = null`, `profit_krw = -7_000`
  - 기존 테스트 `마스터와 주간 활동의 SKU를 모아…`의 `'광고만'` 행 기대값을 `profit_krw: null`에서 `profit_krw: -7_000`으로 바꾼다(새 규칙 때문에 바뀌는 기대값이다)

### 2. KPI 마진율의 분모 (`src/lib/metrics/sku.ts`의 `computeKpis`)

새 규칙: 마진율 = 순이익 합 ÷ **순이익이 `null`이 아닌 SKU의** 매출 합. 그 매출 합이 0이면 `null`. 순이익 합과 매출·광고비 합은 지금 그대로다(매출은 전체 합).

- 테스트:
  - 기존 `채널별 매출·광고비를 합산하고 계산 가능한 이익만 더한다`의 `margin` 기대값을 `24_900 / 66_000`에서 `24_900 / 52_000`으로 바꾼다(`SKU-02`는 순이익이 `null`이라 매출 14,000원이 분모에서 빠진다). `revenue_krw: 66_000`은 그대로다.
  - A(매출 1,000,000원, 이익 300,000원)와 B(매출 1,000,000원, 이익 `null`) → `revenue_krw 2,000,000`, `profit_krw 300,000`, `margin 0.3`
  - 순이익이 있는 SKU가 판매 없이 광고비만 쓴 SKU(매출 0, 이익 −7,000원)뿐이면 → `profit_krw -7_000`, `margin null`
  - 기존의 "모두 `null`이면 이익과 마진율 `null`", "매출 0의 마진율 `null`" 테스트는 그대로 통과해야 한다
- `computeChange`의 `margin_pp`는 바뀐 `margin`을 그대로 쓴다. 따로 고치지 않는다.

### 3. 순이익이 `null`이면 반드시 경고가 있다 (`findMissingCostFields`)

1번 뒤에는 아마존 이익이 `null`인 경우가 "판매 수량이나 판매액이 0보다 크고 원가 정보가 빈 경우"뿐이다. 경고 조건을 이와 정확히 맞춘다.

- `'공장 단가'`: `unit_cost_krw`가 비었고 그 주 `units > 0` 또는 `sales > 0` 또는 `cpQty > 0` (지금은 `sales > 0`이 빠져 있다)
- `'수수료율·FBA 수수료'`, `'쿠팡 공급가'` 조건은 그대로다
- 테스트 (`dashboard.test.ts`): 아래 각 경우에 `report.sku_rows`에서 `profit_krw`가 `null`인 SKU가 모두 `warnings`에 나온다(상품 마스터에 없는 SKU 문구 또는 원가 누락 문구에 그 SKU가 들어 있다). 반대로 `profit_krw`가 `null`이 아닌 SKU는 원가 누락 문구에 나오지 않는다.
  - 판매 없이 광고비만 있고 공장 단가·수수료율이 빈 SKU → `profit_krw`가 숫자이고 원가 누락 경고 없음
  - 판매가 있고 수수료율이 빈 SKU → `profit_krw null`, `수수료율·FBA 수수료` 경고
  - 판매 수량 0, 판매액 > 0이고 공장 단가가 빈 SKU → `profit_krw null`, `공장 단가` 경고
  - 쿠팡 입고가 있고 공급가가 빈 SKU → `profit_krw null`, `쿠팡 공급가` 경고
  - 상품 마스터에 없는 SKU가 판매 → `profit_krw null`, `상품 마스터에 없는 SKU` 경고

### 4. 1일 미만 소진 예상일 표시 (`src/lib/format.ts`의 `formatDays`)

새 규칙: 0보다 크고 1보다 작으면 `'1일 미만'`. 그 밖의 유한한 수는 지금처럼 버림(`Math.floor`) 후 천 단위 쉼표와 `일`. `0`은 `'0일'`(재고 0인 품절에만 나온다). `null`·`undefined`·`NaN`·`Infinity`는 `—`.

- 테스트: `0.5 → '1일 미만'`, `0.01 → '1일 미만'`, `0 → '0일'`, `1 → '1일'`, `1.9 → '1일'`, 기존 `24.6 → '24일'`, `53.57 → '53일'`, `1234.9 → '1,234일'`
- 품절 위험 근거와 3줄 요약은 `formatDays`를 그대로 쓴다. `dashboard.test.ts`에 "재고 5, 일평균 수요 10(소진 0.5일)인 품절 위험 SKU → `detail`이 `소진 예상 1일 미만 < 리드타임 40일 + 안전재고 14일`" 테스트를 더한다.

### 5. 샘플

`src/lib/sample/generate.test.ts`의 기대(광고 손실 1개, 품절 위험 1개, 쿠팡 미납 1건, `warnings` 빈 배열 등)는 그대로 통과해야 한다. 샘플 생성기는 고치지 않는다. 샘플의 숫자 기대값이 1·2번 때문에 바뀌면 바뀐 이유를 summary에 적는다.

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·추가 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (새 파일 없음)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (계산은 lib 순수 함수, 0으로 나누면 `null`, 환산은 `toKrw`만)
3. 결과에 따라 `phases/1-metrics/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 위 1~4 말고 계산 규칙(쿠팡 매출·이익, 손익분기 ACoS, ACoS, 광고 상태, 발주·재고·미납, 정렬, 전주 대비)을 바꾸지 마라. 이유: DATA_SPEC과 이전 step의 테스트가 정한 값이다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라. 바꿀 수 있는 기대값은 위에 적은 두 곳(`'광고만'` 행의 `profit_krw`, KPI fixture의 `margin`)과 새 규칙 때문에 바뀌는 샘플 숫자뿐이다.
- `docs/`를 고치지 마라. 이유: 이미 새 규칙으로 고쳐져 있다.
- `src/types/index.ts`를 고치지 마라. 이유: 타입 모양은 그대로다(`Kpis.margin: number | null`).
- 패키지를 설치하거나 `package.json`, `package-lock.json`을 바꾸지 마라.
- `.gitignore`, `scripts/`, `.claude/`, `.codex/`, `.github/`, `AGENTS.md`, `CLAUDE.md`를 고치지 마라. 이유: 이 step의 범위가 아니다.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지). 이유: 이 브랜치는 이미 push되어 있다.
