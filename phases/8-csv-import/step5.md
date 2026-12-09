# Step 5: review-fixes

PR 리뷰에서 나온 문제 세 가지를 고친다. 가장 중요한 것은 짝이 맞지 않는 따옴표다. 지금은 따옴표가 열린 행부터 파일 끝까지가 한 칸으로 합쳐져 뒤의 행이 오류 없이 사라지고, 앞쪽 행만으로 같은 종류의 기존 데이터 전체가 교체된다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "입력 검증" 절 (이 브랜치에서 "따옴표" 행을 더했다)
- `/src/lib/import/read.ts`, `/src/lib/import/read.test.ts`
- `/src/lib/import/values.ts`, `/src/lib/import/values.test.ts`
- `/src/lib/metrics/settings.ts`

## 작업

테스트를 먼저 고치거나 더한 뒤 구현한다.

### 1. 짝이 맞지 않는 따옴표 (`src/lib/import/read.ts`)

papaparse는 따옴표 문제가 있으면 결과의 `errors`에 `type: 'Quotes'`(`code`: `MissingQuotes` 또는 `InvalidQuotes`)인 항목을 넣는다. 그 항목의 `row`는 레코드 순번(헤더가 0)이다. 지금 코드는 `errors`를 보지 않는다.

```ts
export function unmatchedQuoteError(row: number | null): string
```

- `row`가 숫자면 `${row}행에 짝이 맞지 않는 따옴표(")가 있습니다. 그 행의 따옴표를 지우거나 짝을 맞춘 뒤 다시 올려 주세요`.
- `null`이면 `짝이 맞지 않는 따옴표(")가 있습니다. 따옴표를 지우거나 짝을 맞춘 뒤 다시 올려 주세요`.

`importFile`의 검사 순서를 아래처럼 바꾼다.

1. 확장자 → 크기 → 디코딩·CSV 나누기 → 구분자(세미콜론·탭) 검사: 지금과 같다.
2. 헤더로 종류를 판별한다(지금과 같은 규칙).
3. **새로 추가**: papaparse `errors`에 `type === 'Quotes'`인 항목이 하나라도 있으면, 그중 첫 항목의 `row`에 1을 더한 엑셀 행 번호로 `unmatchedQuoteError`를 만들어 파일 오류로 돌려준다. `row`가 숫자가 아니면 `null`을 넘긴다. 결과는 `{ kind: <2에서 판별한 종류, 없으면 null>, rows: [], errors: [], file_error: <그 문구> }`다. 행 검사는 하지 않는다. 이 검사는 `unknownKind`보다 먼저다(헤더에서 따옴표가 깨지면 열 이름 안내보다 따옴표 안내가 맞다).
4. 그다음은 지금과 같다(`unknownKind`, 행 검사, `noRows`, `noValidRows`).

`FILE_ERRORS`의 기존 문구와 다른 검사는 바꾸지 않는다. 셀 안의 줄바꿈처럼 따옴표가 바르게 닫힌 경우는 지금처럼 정상이다.

### 2. 정수 범위 (`src/lib/import/values.ts`)

`int`는 지금 숫자만 있으면 통과해서 `99999999999999999999`가 정밀도를 잃은 값으로 들어간다. 쉼표를 지운 값이 `Number.isSafeInteger`가 아니면 오류로 바꾼다.

### 3. import 경로 (`src/lib/metrics/settings.ts`)

`import { formatInt } from '../format'`을 다른 파일과 같은 `@/lib/format`으로 바꾼다. 동작은 같다.

### 4. 테스트

`src/lib/import/read.test.ts`에 추가:
- 판매 파일: 헤더, 정상 2행, 3행 `2026-11-02,"SKU-01,5,10.00`(따옴표가 열리고 닫히지 않음), 그 뒤 정상 2행 → `{ file_name, kind: 'amazon_sales', rows: [], errors: [], file_error: '3행에 짝이 맞지 않는 따옴표(")가 있습니다. 그 행의 따옴표를 지우거나 짝을 맞춘 뒤 다시 올려 주세요' }`
- 빈 줄도 센다: 헤더, 정상 행, 빈 줄, 따옴표가 열린 행 → `4행에 …`
- 닫은 따옴표 뒤에 글자가 붙은 셀(`007,"a"b`) → 상품 마스터, `2행에 …`
- 헤더에서 따옴표가 열림(`sku,"name` 다음 줄 `007,x`) → `kind: null`, `1행에 …`
- 따옴표로 감싸지 않은 셀 안의 따옴표(`007,a"b`) → 오류 없이 상품명 `a"b`(지금 동작 유지)
- `unmatchedQuoteError(null)` → 행 번호 없는 문구

`src/lib/import/values.test.ts`에 추가:
- int `'9007199254740991'` → `9007199254740991`
- int `'9007199254740992'`, `'99999999999999999999'` → 오류

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·새 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (새 파일 없음)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib/import`는 예외를 던지지 않음)
3. 결과에 따라 `phases/8-csv-import/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 따옴표 문제가 있는 파일의 앞쪽 정상 행을 반영하지 마라(`rows`를 채우지 마라). 이유: 같은 종류는 통째로 교체되므로, 일부 행만 반영하면 기존 데이터가 사라진다.
- papaparse의 `Quotes`가 아닌 다른 `errors`로 파일을 막지 마라. 이유: 이번 문제는 따옴표뿐이고, 다른 경우는 지금 규칙(행 오류)으로 충분하다.
- 오류 행 번호 규칙(레코드 순번 + 1, 셀 안 줄바꿈은 행을 늘리지 않음)을 바꾸지 마라. 이유: 엑셀은 줄바꿈이 든 칸을 한 행으로 보여 주므로 지금 번호가 엑셀 행 번호다.
- `toCsv`에 papaparse `escapeFormulae`를 켜지 마라. 이유: `-`로 시작하는 정산 음수 금액 앞에 `'`가 붙어 샘플 CSV 왕복이 깨진다.
- `src/components/`, `src/app/`의 파일을 고치지 마라. 이유: 화면은 다음 phase의 범위다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 이 브랜치에서 고쳤고, 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
