# Step 2: csv-import

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/CLAUDE.md`
- `/docs/ARCHITECTURE.md` (lib/import 시그니처, 오류 처리, 테스트)
- `/docs/DATA_SPEC.md` (표준 양식, 입력 검증)
- `/docs/ADR.md`
- step 1 산출물: `/src/types/index.ts`, `/src/lib/import/columns.ts`, `/src/lib/metrics/period.ts`, `/src/lib/sample/generate.ts`, `/src/lib/sample/csv.ts`

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

업로드한 파일 바이트를 `ImportResult`로 바꾸고, 결과를 `Dataset`에 반영하는 가져오기 계층을 만든다. `papaparse`와 `@types/papaparse`를 설치한다. 각 파일은 테스트를 먼저 쓴다.

**핵심 규칙: `src/lib/import/`의 어떤 함수도 예외를 던지지 않는다.** 오류는 결과에 담는다.

1. **`decode.ts`** — `decodeText(bytes: Uint8Array): string`
   - UTF-8 BOM(EF BB BF)이 있으면 떼고 UTF-8로 읽는다.
   - 없으면 `new TextDecoder('utf-8', { fatal: true })`로 시도하고, 실패하면 `new TextDecoder('euc-kr')`로 읽는다.
2. **`parse.ts`** — `parseTable(text): { headers: string[]; rows: string[][] }`
   - papaparse: `header: false`, `dynamicTyping: false`, `skipEmptyLines: 'greedy'`, 구분자 자동 판별(`delimitersToGuess: [',', '\t']`).
   - `headers`는 첫 행을 trim·소문자로 바꾼 것, `rows`는 나머지 행.
3. **`values.ts`** — `parseValue(spec: ColumnSpec, raw: string): { ok: true; value: string | number | null } | { ok: false }`
   - 앞뒤 공백 제거 후 빈 값: 선택 컬럼이면 `{ ok: true, value: null }`, 필수면 `{ ok: false }`.
   - text / int / money / rate / date / enum 규칙은 DATA_SPEC "입력 검증" 표를 그대로 따른다. 날짜는 `YYYY-MM-DD`로 정규화하고 `isValidDate`로 확인한다. enum은 소문자로 비교한다.
4. **`detect.ts`** — `detectKind(headers: string[]): FileKind | null`
   - 필수 컬럼이 모두 있는 종류. 여럿이면 헤더와 일치하는 컬럼 수가 더 많은 종류. 없으면 `null`.
5. **`importFile.ts`** — `importFile(file: { name: string; bytes: Uint8Array }): ImportResult`
   - 순서: 확장자(csv·tsv·txt, 대소문자 무시) → 크기(10MB = 10 × 1024 × 1024 바이트 초과면 오류) → `decodeText` → `parseTable` → 헤더만 있거나 비었으면 "데이터 행이 없습니다" → `detectKind`(실패: "빈 양식과 열 이름을 맞춰 주세요") → 행 변환.
   - 행 변환: `COLUMNS[kind]`의 각 컬럼을 헤더 위치로 찾는다(선택 컬럼은 열이 없으면 `null`). 한 컬럼이라도 실패하면 그 행은 빼고 `{ row, message: '<n>행: <컬럼> 값이 올바르지 않습니다' }`를 남긴다(첫 실패 컬럼 하나만). `row`는 헤더를 1행으로 센 번호(첫 데이터 행 = 2).
   - 파일 수준 오류는 `kind: null`(판별 전) 또는 판별된 종류, `rows: []`, `file_error: '<문구>'`. 문구는 DATA_SPEC 그대로.
   - 함수 전체를 try/catch로 감싸 예상 못 한 오류도 `file_error: '파일을 읽을 수 없습니다'`로 돌려준다.
6. **`apply.ts`**
   - `emptyDataset(): Dataset` — 모든 종류가 빈 배열.
   - `applyImport(base: Dataset | null, results: ImportResult[]): Dataset` — `base`가 `null`이면 `emptyDataset()`에서 시작. `kind`가 있고 `file_error`가 없고 `rows`가 1개 이상인 결과만 쓴다. 같은 종류의 결과는 행을 이어 붙여 그 종류를 통째로 교체한다. `base`를 변경하지 않는다(새 객체 반환).
   - `dateRangeOf(kind, rows): DateRange | null` — 그 종류의 첫 번째 date 컬럼 기준 최소~최대. date 컬럼이 없거나(products) 행이 없으면 `null`.

**테스트**
- `decodeText`: BOM 있는 UTF-8, BOM 없는 UTF-8, EUC-KR 바이트(테스트 안에 직접: `'상품'` = `0xBB 0xF3 0xC7 0xB0`, `'원가'` = `0xBF 0xF8 0xB0 0xA1`).
- `parseTable`: CSV·TSV 자동 판별, 따옴표 안 쉼표, 빈 줄 무시, 헤더 trim·소문자.
- `parseValue`: DATA_SPEC 규칙을 `it.each` 표로(통과: `"1,234"`, `"$19.99"`, `"₩1,000원"`, `"15%"`, `"0.15"`, `"2026/9/1"` → `"2026-09-01"`, `"2026-11-29 13:00"` / 실패: `"-1"`(int), `"1.5"`(int), `"abc"`, `"150%"`, `"2026-02-30"`, `"2026-13-01"`, 정의되지 않은 enum). 음수 money는 `allow_negative`일 때만 통과.
- `detectKind`: 6종 각각, 대소문자·공백 섞인 헤더, 알 수 없는 헤더 → `null`.
- `importFile`: xlsx 확장자 오류, 10MB 초과 오류, 헤더만 있는 파일, 오류 행 번호와 문구, EUC-KR 파일의 한글 값, 아무 바이트나 넣어도 예외 없음.
- **샘플 왕복**: `generateSample()`의 6종 각각 `toCsv` → `TextEncoder`로 바이트 → `importFile` → `kind` 일치, 오류 0건, `rows`가 원본과 deep equal.
- `applyImport`: `null`에서 시작, 종류별 교체(다른 종류는 유지), 같은 종류 여러 파일 이어 붙이기, 실패·빈 결과는 무시, `base` 불변. `dateRangeOf`.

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
   - CLAUDE.md CRITICAL 규칙을 위반하지 않았는가? (lib/import는 예외를 던지지 않음, 날짜는 period 헬퍼)
3. 결과에 따라 `phases/0-mvp/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 검증에 zod를 쓰지 마라. 이유: 양식 검증은 `COLUMNS` 정의와 `parseValue` 하나로 한다(ADR). zod는 AI 라우트에서만 쓴다.
- UTF-16, xlsx, 엑셀 일련번호 날짜, 미국식 날짜(MM/DD/YYYY)를 지원하지 마라. 이유: 2차 범위다. 이런 값은 행 오류가 되면 충분하다.
- 키 기준 병합이나 중복 제거를 만들지 마라. 이유: 업로드는 종류별 통째 교체다(ADR-003).
- 화면 코드를 만들지 마라. 이유: step 7의 범위다.
- 기존 테스트를 깨뜨리지 마라
