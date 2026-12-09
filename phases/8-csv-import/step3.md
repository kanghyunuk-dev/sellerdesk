# Step 3: sample-csv

데이터 화면에서 내려받을 빈 양식 CSV(`templateCsv`)와 샘플 CSV(`toCsv`)를 만든다. 샘플 CSV를 다시 올리면 오류 없이 같은 데이터가 되어야 한다(샘플 CSV 왕복). 다음 phase의 브라우저 확인 S7이 이 6개 파일을 한 번에 올린다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "표준 양식 6종", "샘플 데이터"(내려받는 CSV) 절
- `/docs/ARCHITECTURE.md`의 "모듈 경계"(lib/sample), "테스트"(가져오기) 절
- `/src/types/index.ts` (`FileKind`, `RecordByKind`)
- `/src/lib/import/schema.ts` (`COLUMNS`, `FILE_KINDS`)
- `/src/lib/import/read.ts` (`importFile`, `FILE_ERRORS`)
- `/src/lib/sample/generate.ts` (`generateSample`)

## 작업

테스트를 먼저 쓴 뒤 구현한다.

### 1. `templateCsv`, `toCsv` (`src/lib/sample/csv.ts`)

```ts
import type { FileKind, RecordByKind } from '@/types';

export function templateCsv(kind: FileKind): string
export function toCsv<K extends FileKind>(kind: K, rows: readonly RecordByKind[K][]): string
```

- 맨 앞에 UTF-8 BOM(`﻿`)을 붙인다. 이유: 엑셀에서 한글이 깨지지 않는다.
- 첫 줄은 `COLUMNS[kind]`의 이름을 양식 순서대로 쉼표로 이은 헤더다. 필수·선택 컬럼을 모두 넣는다.
- `toCsv`는 그 아래에 행마다 같은 컬럼 순서로 값을 쓴다. `null`은 빈 칸, 숫자는 `String(value)`, 문자열은 그대로다.
- 쉼표·쌍따옴표·줄바꿈이 든 값은 쌍따옴표로 감싸고 안의 쌍따옴표는 두 번 쓴다. papaparse의 `unparse`를 써도 된다.
- 줄바꿈은 `\r\n`이고, 마지막 줄 뒤에도 `\r\n`을 붙인다. `templateCsv(kind)`는 `'﻿' + 헤더 + '\r\n'`이다.
- 파일명은 이 step에서 만들지 않는다(다음 phase의 화면이 정한다).

### 2. 테스트 (`src/lib/sample/csv.test.ts`)

- `templateCsv('amazon_sales')`가 정확히 `'﻿date,sku,units_ordered,ordered_product_sales_usd\r\n'`
- `templateCsv('products')`의 헤더가 DATA_SPEC 순서 10개 컬럼(`sku,name,unit_cost_krw,amazon_landing_cost_krw,coupang_inbound_cost_krw,lead_time_days,moq,amazon_referral_rate,amazon_fba_fee_usd,coupang_supply_price_krw`)
- 6종 모두 빈 양식을 `importFile`로 읽으면 `kind`가 그 종류이고 `file_error`가 `FILE_ERRORS.noRows`다(S8의 "빈 양식을 그대로 올리면 데이터 행이 없습니다")
- `toCsv` 값 처리: `null` → 빈 칸, 음수 `-12.5` → `-12.5`, 쉼표와 쌍따옴표가 든 상품명 `코팅, "A"` → `"코팅, ""A"""`
- **샘플 CSV 왕복**: `generateSample()`의 6종 각각 `toCsv(kind, sample[kind])`를 `TextEncoder`로 바이트로 만들어 `importFile({ name: \`${kind}.csv\`, bytes })`로 읽으면 `kind`가 같고, `errors`가 `[]`, `file_error`가 `null`, `rows`가 `sample[kind]`와 `toEqual`이다

왕복 테스트가 실패하면 원인을 찾아 `csv.ts`나 `src/lib/import/`의 읽기 규칙을 고친다. `toEqual`은 `-0`과 `0`을 다르게 보니 그런 차이가 나면 값이 어디서 생기는지 확인한다. 테스트 비교를 느슨하게 바꾸거나 샘플 생성 결과를 바꾸지 마라.

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·새 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/lib/sample/` 안에만 새 파일)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib`에서 react·next import 없음)
3. 결과에 따라 `phases/8-csv-import/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 컬럼 목록을 `csv.ts`에 다시 적지 마라. `COLUMNS`를 쓴다. 이유: 양식이 두 곳에 있으면 한쪽만 바뀌어 왕복이 깨진다.
- 금액을 반올림하거나 `toFixed`로 바꿔 쓰지 마라. 이유: 왕복 결과가 원래 값과 달라진다. 샘플 금액은 이미 소수 2자리로 만들어져 있다.
- `generateSample`의 결과(`src/lib/sample/generate.ts`)를 바꾸지 마라. 이유: 개요·리포트의 기대 수치와 브라우저 확인 S1이 이 샘플에 맞춰져 있다.
- 브라우저 다운로드 코드(`Blob`, `URL.createObjectURL`, `document`)를 `src/lib`에 넣지 마라. 이유: `lib`는 순수 함수만 둔다. 다운로드는 다음 phase의 화면이 한다.
- `src/components/`, `src/app/`의 파일을 고치지 마라. 이유: 화면은 다음 phase의 범위다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 이 브랜치에서 고쳤고, 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
