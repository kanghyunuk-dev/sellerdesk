# Step 0: import-schema

CSV 가져오기(`src/lib/import/`)의 바탕을 만든다. 표준 양식 6종의 컬럼 정의와, 셀 하나의 글자를 값으로 바꾸는 함수다. 다음 step의 `importFile`과 그다음 step들의 빈 양식·샘플 CSV가 이 정의를 같이 쓴다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "표준 양식 6종", "입력 검증" 절
- `/docs/ARCHITECTURE.md`의 "디렉토리 구조", "모듈 경계" 절
- `/src/types/index.ts` (`FileKind`, 레코드 타입 `Product`·`AmazonSale`·`AmazonAd`·`SettlementLine`·`InventorySnapshot`·`CoupangPO`, `RecordByKind`)
- `/src/lib/metrics/period.ts` (`isValidDate`)
- `/src/lib/sample/generate.ts` (`generateSample`, 테스트에서 컬럼 이름 확인용)

## 작업

테스트를 먼저 쓴 뒤 구현한다. `src/lib/import/` 폴더는 아직 없다. 이 step에서 만든다.

### 1. 양식 정의 (`src/lib/import/schema.ts`)

```ts
import type { FileKind } from '@/types';

export const FILE_KINDS: readonly FileKind[];            // 양식 표 순서
export const FILE_KIND_LABELS: Readonly<Record<FileKind, string>>;

export type ValueType = 'text' | 'int' | 'money' | 'signed_money' | 'rate' | 'date' | 'amount_type';

export interface ColumnSpec {
  name: string;       // CSV 헤더 이름 = 레코드 필드 이름
  type: ValueType;
  required: boolean;
}

export const COLUMNS: Readonly<Record<FileKind, readonly ColumnSpec[]>>;  // 양식 표의 컬럼 순서
```

- `FILE_KINDS` 순서: `products`, `amazon_sales`, `amazon_ads`, `amazon_settlement`, `inventory`, `coupang_po`.
- `FILE_KIND_LABELS`: `상품 마스터`, `아마존 판매`, `아마존 광고`, `아마존 정산`, `재고`, `쿠팡 발주·입고`.
- `COLUMNS`는 DATA_SPEC "표준 양식 6종" 표를 그대로 옮긴다. 컬럼 순서도 표와 같다. `?`가 붙은 컬럼은 `required: false`다.
- 값 타입은 DATA_SPEC 규칙을 따른다: `*_qty`·`units_ordered`·`available`·`inbound`·`lead_time_days`·`moq` = `int`, `*_usd`·`*_krw` = `money`, `amazon_referral_rate` = `rate`, `date`·`*_date` = `date`, `amount_type` = `amount_type`, 나머지 = `text`.
- 예외 하나: 아마존 정산의 `amount_usd`는 `signed_money`다(음수 허용). 다른 금액 컬럼은 모두 `money`(음수 오류)다.

### 2. 셀 값 읽기 (`src/lib/import/values.ts`)

```ts
import type { ValueType } from './schema';

export type CellValue = string | number | null;
export type CellResult = { ok: true; value: CellValue } | { ok: false };

export function parseCell(type: ValueType, raw: string): CellResult
```

- 먼저 `raw`의 앞뒤 공백을 지운다. 빈 문자열이면 타입과 관계없이 `{ ok: true, value: null }`이다. 필수 컬럼인지 판단은 다음 step의 호출하는 쪽이 한다.
- `text`: 앞뒤 공백만 지운 문자열. 앞자리 0을 지우지 않는다(`'007'` → `'007'`).
- `int`: 쉼표를 지운 뒤 숫자만 있는 0 이상의 정수(`/^\d+$/`). 소수, 음수, 지수(`1e3`), `+` 부호는 오류다.
- `money`: 쉼표, `$`, `₩`, `원`, 공백을 모두 지운 뒤 0 이상의 숫자(소수 허용). 지운 뒤 빈 문자열(`'$'`), 음수, 지수, 숫자가 아닌 글자는 오류다.
- `signed_money`: `money`와 같고 음수(`-12.5`, `-$3.00`, `$-3.00`)도 허용한다. 결과가 `-0`이면 `0`으로 바꾼다. 이유: 테스트의 `toEqual`과 화면 표시에서 `-0`이 문제를 만든다.
- `rate`: `15%`(숫자 뒤 `%`, 사이 공백 허용)이면 100으로 나눈 값, 아니면 숫자 그대로(`0.15`). 결과는 0 이상 1 미만이어야 한다. `15`(퍼센트 없이 1 이상), `100%`, 음수는 오류다.
- `date`: `YYYY-MM-DD` 또는 `YYYY/MM/DD`. 월과 일은 한 자리도 허용한다. `YYYY-MM-DD`(두 자리로 채움)로 바꾼 뒤 `isValidDate`로 달력에 있는 날짜인지 확인한다. 연도 4자리가 아니거나, 다른 구분자(`.`), 시간이 붙은 값은 오류다.
- `amount_type`: 소문자로 바꾼 값이 `sales`·`referral_fee`·`fba_fee`·`refund`·`other` 중 하나여야 한다.
- 오류는 `{ ok: false }`로 돌려주고 예외를 던지지 않는다.

### 3. 테스트

`src/lib/import/schema.test.ts`:
- `FILE_KINDS`가 위 순서와 같다.
- 6종 모두 `generateSample()[kind][0]`의 필드 이름 집합과 `COLUMNS[kind]`의 이름 집합이 같다(정렬해서 비교). 이유: 컬럼 이름 = 레코드 필드 이름이어야 다음 step의 레코드가 타입과 맞는다.
- 종류별 필수 컬럼 이름 목록이 DATA_SPEC과 같다. 예: `amazon_sales` → `['date', 'sku', 'units_ordered', 'ordered_product_sales_usd']`, `products` → `['sku', 'name']`, `amazon_settlement` → `['settlement_id', 'posted_date', 'amount_type', 'amount_usd']`.
- `amazon_settlement`의 `amount_usd`만 `signed_money`다.

`src/lib/import/values.test.ts` (표로 묶어 `it.each`를 써도 된다):

| 타입 | 입력 → 결과 |
|---|---|
| 모든 타입 | `''`, `'   '` → `null` |
| text | `'  A-01 '` → `'A-01'`, `'007'` → `'007'` |
| int | `'1,234'` → `1234`, `' 12 '` → `12`, `'0'` → `0` / `'-1'`, `'1.5'`, `'abc'`, `'1e3'`, `'+3'` → 오류 |
| money | `'$1,234.56'` → `1234.56`, `'₩12,000'` → `12000`, `'12,000원'` → `12000`, `'1 234'` → `1234`, `'0'` → `0` / `'-5'`, `'$'`, `'1.2.3'`, `'abc'`, `'1e3'` → 오류 |
| signed_money | `'-12.5'` → `-12.5`, `'-$3.00'` → `-3`, `'$-3.00'` → `-3`, `'-0'` → `0`(`Object.is(value, 0)`이 참) / `'--1'`, `'$'` → 오류 |
| rate | `'15%'` → `0.15`, `'15 %'` → `0.15`, `'0.15'` → `0.15`, `'0'` → `0`, `'0.999'` → `0.999` / `'1'`, `'15'`, `'100%'`, `'-0.1'`, `'%'`, `'abc%'` → 오류 |
| date | `'2026-11-29'` → `'2026-11-29'`, `'2026/11/29'` → `'2026-11-29'`, `'2026/1/5'` → `'2026-01-05'`, `'2026-1-5'` → `'2026-01-05'`, `'2028-02-29'` → `'2028-02-29'` / `'2026-02-30'`, `'2026-13-01'`, `'26-11-29'`, `'2026.11.29'`, `'2026-11-29 00:00'` → 오류 |
| amount_type | `'sales'` → `'sales'`, `' Refund '` → `'refund'` / `'fee'` → 오류 |

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·새 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/lib/import/` 안에만 새 파일)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib`에서 react·next import 없음, 예외를 던지지 않음, `new Date('YYYY-MM-DD')` 없음)
3. 결과에 따라 `phases/8-csv-import/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `importFile`, `applyImport`를 이 step에서 만들지 마라. 이유: 다음 step들의 범위다.
- 날짜를 `new Date('YYYY-MM-DD')`나 `Date.parse`로 검사하지 마라. 이유: 시간대에 따라 날짜가 바뀌고 AGENTS.md가 금지한다. `isValidDate`를 쓴다.
- `src/lib/import/index.ts` 같은 다시 내보내기 파일을 만들지 마라. 이유: TDD 가드가 테스트 없는 파일을 막고, 필요 없는 추상화다. 쓰는 쪽은 `@/lib/import/schema`처럼 파일을 직접 import한다.
- `src/types/index.ts`의 기존 타입을 바꾸지 마라. 이유: 화면과 계산 전체가 쓴다. `ValueType`, `ColumnSpec`은 `schema.ts` 안에 둔다.
- `src/components/`, `src/app/`의 파일을 고치지 마라. 이유: 화면은 다음 phase의 범위다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 이 브랜치에서 고쳤고, 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
