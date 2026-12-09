# Step 1: import-file

CSV 파일 하나를 읽어 `ImportResult`로 바꾸는 `importFile`을 만든다. 파일 확인(확장자, 크기, 구분자), 인코딩, 헤더 정리, 종류 판별, 행 검사를 한다. 화면은 다음 phase에서 이 결과로 결과 카드를 그린다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "표준 양식 6종", "입력 검증" 절
- `/docs/ARCHITECTURE.md`의 "모듈 경계"(lib/import), "오류 처리"(가져오기) 절
- `/src/types/index.ts` (`ImportResult`, `AnyRecord`, `FileKind`)
- `/src/lib/import/schema.ts`, `/src/lib/import/values.ts`와 각 테스트 (이전 step에서 만든 양식 정의와 셀 값 읽기)
- `node_modules/papaparse`의 타입(`@types/papaparse`). 이미 설치돼 있다

## 작업

테스트를 먼저 쓴 뒤 구현한다.

### 1. `importFile` (`src/lib/import/read.ts`)

```ts
import type { ImportResult } from '@/types';

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export const FILE_ERRORS: {
  readonly notCsv: "엑셀 파일은 'CSV UTF-8'로 저장해 올려 주세요";
  readonly tooLarge: '파일이 너무 큽니다(최대 10MB)';
  readonly unknownKind: '빈 양식과 열 이름을 맞춰 주세요';
  readonly noRows: '데이터 행이 없습니다';
  readonly noValidRows: '올바른 데이터 행이 없습니다';
};

export function importFile(file: { name: string; bytes: Uint8Array }): ImportResult
```

`file_name`은 언제나 `file.name` 그대로다. 아래 순서로 검사하고, 파일 오류가 나면 그 자리에서 결과를 돌려준다.

1. **확장자**: `name`을 소문자로 바꿔 `.csv`로 끝나지 않으면 `notCsv`.
2. **크기**: `bytes.length > MAX_FILE_BYTES`이면 `tooLarge`. 정확히 10MB는 통과한다.
3. **인코딩**: `new TextDecoder('utf-8')`로 읽는다. 맨 앞 BOM(`﻿`)은 남아 있으면 지운다. EUC-KR 처리는 6순위이므로 하지 않는다.
4. **CSV 나누기**: papaparse로 `header: false`, `delimiter: ','`, `skipEmptyLines: false`로 나눈다. 쌍따옴표로 감싼 셀 안의 쉼표·줄바꿈은 셀 내용이다. 줄바꿈은 `\r\n`, `\n` 모두 된다.
5. **헤더**: 첫 레코드가 헤더다. 셀마다 앞뒤 공백을 지우고 소문자로 바꾼다. 셀이 하나뿐이고 그 안에 탭이나 세미콜론이 있으면 `notCsv`(구분자가 쉼표가 아님). 헤더가 없거나 모두 빈 칸이면 `unknownKind`.
6. **종류 판별**: `COLUMNS[kind]`의 필수 컬럼이 헤더에 모두 있는 종류를 찾는다. 없으면 `unknownKind`, `kind: null`. 둘 이상이면 필수 컬럼이 더 많은 종류, 개수가 같으면 `FILE_KINDS`에서 앞선 종류다. 같은 이름의 헤더가 여러 번 나오면 첫 번째 열을 쓴다. 양식에 없는 열은 무시한다.
7. **행 검사**: 헤더 다음 레코드부터 하나씩 본다.
   - 행 번호 = 레코드 순번 + 1이다(헤더가 1행, 그다음이 2행). 엑셀에서 연 행 번호와 같다. 셀 안 줄바꿈은 행을 늘리지 않는다.
   - 모든 셀이 빈 칸(공백만 포함)인 레코드는 빈 줄이다. 오류 없이 건너뛰지만 번호는 센다.
   - 그 종류의 컬럼마다 셀 글자를 `parseCell`로 읽는다. 열이 없는 선택 컬럼과 셀이 모자란 짧은 행은 빈 칸(`''`)으로 본다.
   - 틀린 컬럼: `parseCell`이 `{ ok: false }`이거나, 필수 컬럼인데 값이 `null`이다.
   - 틀린 컬럼이 있으면 그 행은 빼고 `errors`에 `{ row, message: '<컬럼들> 값이 올바르지 않습니다' }` 하나를 넣는다. 컬럼들은 `COLUMNS` 순서대로 `, `로 잇는다(예: `date, units_ordered 값이 올바르지 않습니다`). `message`에 행 번호(`3행:`)는 넣지 않는다. 화면이 붙인다.
   - 틀린 컬럼이 없으면 `COLUMNS[kind]`의 필드만 가진 레코드를 `rows`에 넣는다(양식에 없는 열의 값은 넣지 않는다).
8. **결과**:
   - 빈 줄 말고 데이터 행이 하나도 없으면 `noRows`(`kind`는 판별한 값, `rows: []`, `errors: []`).
   - 데이터 행은 있지만 모두 틀렸으면 `noValidRows`(`kind`는 판별한 값, `rows: []`, `errors`는 그대로).
   - 그 밖에는 `file_error: null`.
   - 이 규칙으로 `file_error === null`이면 언제나 `kind !== null`이고 `rows.length > 0`이다. 다음 step의 `applyImport`와 화면은 `file_error === null`만으로 반영 여부를 판단한다.

예외를 던지지 않는다. 예상하지 못한 예외는 함수 안에서 잡아 `{ kind: null, rows: [], errors: [], file_error: FILE_ERRORS.notCsv }`로 돌려준다.

### 2. 테스트 (`src/lib/import/read.test.ts`)

CSV 글자를 `new TextEncoder().encode(...)`로 바이트로 만들어 넣는다. 기대값은 결과 객체 전체를 `toEqual`로 비교한다(행이 많은 경우는 해당 필드만).

- 정상 `amazon_sales` 2행 → `kind: 'amazon_sales'`, 숫자로 바뀐 레코드 2개, `errors: []`, `file_error: null`, `file_name` 그대로
- BOM 바이트(`0xEF 0xBB 0xBF`)로 시작해도 같은 결과
- 헤더 ` SKU , Name `(공백·대문자) → `products`, 선택 컬럼이 없으면 그 필드는 `null`
- 열 순서가 양식과 달라도 맞게 읽고, 양식에 없는 열(`memo`)은 레코드에 없다
- 확장자 `.CSV`는 통과, `.xlsx`·`.txt` → `notCsv`, `kind: null`
- 바이트 길이 `MAX_FILE_BYTES + 1` → `tooLarge`, `MAX_FILE_BYTES`와 같으면 크기 오류가 아니다
- 세미콜론으로 나눈 헤더(`date;sku;units_ordered;ordered_product_sales_usd`), 탭으로 나눈 헤더 → `notCsv`
- 알 수 없는 헤더(`a,b,c`) → `unknownKind`, `kind: null`. 빈 파일(0바이트) → `unknownKind`
- 헤더만 있음, 헤더 + 빈 줄만 있음 → `noRows`, `kind`는 판별한 종류
- 행 오류: 2행 정상, 3행 `units_ordered`가 `abc` → `errors: [{ row: 3, message: 'units_ordered 값이 올바르지 않습니다' }]`, `rows` 1개, `file_error: null`
- 빈 줄도 번호를 센다: 헤더, 빈 줄, 틀린 행 → 그 오류는 `row: 3`
- 셀 안 줄바꿈: 헤더, 상품명에 줄바꿈이 든 정상 행(2행), 틀린 행 → 그 오류는 `row: 3`. 셀 안 쉼표(`"코팅, 시트"`)는 상품명에 그대로 들어간다
- 한 행에 틀린 값 두 개(`date`, `units_ordered`) → 오류 하나, `message: 'date, units_ordered 값이 올바르지 않습니다'`
- 필수 값이 빈 칸 → 행 오류. 선택 값이 빈 칸 → `null`, 오류 없음. 셀이 모자란 짧은 행 → 필수 값이 빠졌으면 행 오류
- 모든 행이 틀림 → `noValidRows`, `kind`는 판별한 종류, `errors`는 행마다 하나, `rows: []`
- 종류 판별: `sku,name,date,units_ordered,ordered_product_sales_usd` → `amazon_sales`(필수 컬럼이 더 많음). `date,sku,units_ordered,ordered_product_sales_usd,spend_usd,sales_usd` → `amazon_sales`(개수가 같으면 앞선 종류)
- 정산: `amount_usd`가 `-12.5`인 행은 정상, `sku`가 빈 칸이면 `null`. 판매의 `ordered_product_sales_usd`가 음수면 행 오류
- CRLF(`\r\n`) 줄바꿈 파일도 같은 결과
- 같은 헤더가 두 번(`sku,sku,name`)이면 첫 번째 열 값을 쓴다
- 사용자 헤더가 `__proto__`, `constructor`여도 예외 없이 `unknownKind`
- 무작위 바이트(`0xFF`가 이어진 바이트)에 `.csv` 이름 → 예외 없이 `file_error`가 `null`이 아닌 결과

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
   - ADR 기술 스택을 벗어나지 않았는가? (papaparse만 쓰고 패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (예외를 던지지 않음, 사용자 값인 헤더 이름을 키로 쓰는 조회는 `Map`이나 배열 `indexOf`, `src/lib`에서 react·next import 없음)
3. 결과에 따라 `phases/8-csv-import/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 헤더 이름을 일반 객체의 키로 쓰지 마라(`{ [header]: index }`). 이유: `__proto__` 같은 사용자 값이 객체 원형을 건드린다. AGENTS.md가 사용자 값 키에는 `Map`을 쓰라고 한다.
- papaparse의 `header: true`를 쓰지 마라. 이유: 같은 이름의 헤더를 다른 이름으로 바꾸고, 행 번호를 직접 세기 어렵다.
- 오류 `message`에 행 번호를 넣지 마라. 이유: ARCHITECTURE가 화면이 `n행: `을 붙이도록 정했다. 두 번 붙는다.
- 모든 행이 틀린 파일을 `file_error: null`로 돌려주지 마라. 이유: 반영되면 기존 데이터가 빈 데이터로 바뀐다(DATA_SPEC "반영").
- EUC-KR 다시 읽기, 실제 아마존 리포트 열 이름 맞추기, xlsx 읽기를 넣지 마라. 이유: 6순위이거나 MVP 제외 사항이다.
- `applyImport`를 이 step에서 만들지 마라. 이유: 다음 step의 범위다.
- `src/components/`, `src/app/`의 파일을 고치지 마라. 이유: 화면은 다음 phase의 범위다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 이 브랜치에서 고쳤고, 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
