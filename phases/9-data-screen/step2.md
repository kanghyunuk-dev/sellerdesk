# Step 2: coverage-table

데이터 화면의 "보유 데이터 현황" 표를 `CoverageTable`로 만든다. 6종마다 행 수, 기간, 빈 양식·샘플 CSV 내려받기를 둔다. 페이지에 붙이는 것은 step 4다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/PRD.md`의 "화면"(`/data`) 절
- `/docs/UX_GUIDE.md`의 "데이터 화면 (4순위)", "접근성" 절
- `/docs/DESIGN.md`의 "버튼"(Text), "표" 절
- `/docs/DATA_SPEC.md`의 "샘플 데이터"(내려받는 CSV 파일명) 절
- `/docs/BROWSER_TESTING.md`의 S7-3, S9-2
- `/src/types/index.ts` (`Coverage`)
- `/src/lib/import/schema.ts` (`FILE_KINDS`, `FILE_KIND_LABELS`)
- `/src/lib/sample/csv.ts` (`templateCsv`, `toCsv`), `/src/lib/sample/generate.ts` (`generateSample`)
- `/src/lib/format.ts` (`formatInt`, `DASH`)
- `/src/components/ExcelDownloadButton.tsx` (브라우저 다운로드 방식. 이 파일은 고치지 않는다)

## 작업

테스트를 먼저 쓴 뒤 구현한다.

### 1. 파일 내려받기 (`src/components/downloadFile.ts`)

```ts
export function downloadFile(fileName: string, content: BlobPart, type: string): void
```

- `Blob`을 만들고 `URL.createObjectURL` → 숨긴 `<a download>`를 눌러 저장 → 링크를 지우고 잠시 뒤 `URL.revokeObjectURL`. `ExcelDownloadButton`과 같은 방식이다.

### 2. `CoverageTable` (`src/components/CoverageTable.tsx`)

```tsx
export function CoverageTable({ coverage }: { coverage: Coverage }): JSX.Element
```

- DESIGN "표" 클래스. 머리(`<th>`): `종류`, `행 수`, `기간`, `내려받기`. 행은 `FILE_KINDS` 순서 6개.
- 종류: `FILE_KIND_LABELS[kind]`.
- 행 수: 0이면 `없음`(`text-neutral-500`), 아니면 `formatInt(rows)`. 숫자는 오른쪽 정렬, `tabular-nums`.
- 기간: `start ~ end`, 없으면 `—`(`DASH`, 상품 마스터는 늘 `—`).
- 내려받기: Text 버튼 두 개 `빈 양식`, `샘플 CSV`. 화면 읽기 프로그램이 구분하도록 `aria-label`을 `<한글명> 빈 양식 내려받기`, `<한글명> 샘플 CSV 내려받기`로 단다.
  - 빈 양식 → `downloadFile('SellerDesk_빈양식_<kind>.csv', templateCsv(kind), 'text/csv;charset=utf-8')`
  - 샘플 CSV → `downloadFile('SellerDesk_샘플_<kind>.csv', toCsv(kind, sample[kind]), 'text/csv;charset=utf-8')`. `sample`은 누를 때 `generateSample()`로 만든다(렌더링마다 만들지 않는다).
- 링크가 아니라 `<button type="button">`이다(눌러서 파일을 만드는 동작).

### 3. 테스트

`src/components/downloadFile.test.ts` (`// @vitest-environment jsdom`): `URL.createObjectURL`·`revokeObjectURL`을 mock하고, 링크의 `download`가 파일 이름이고 클릭된 뒤 문서에서 지워지는지, Blob의 `type`이 넘긴 값인지 확인한다.

`src/components/CoverageTable.test.tsx` (`// @vitest-environment jsdom`):
- `computeDashboard(generateSample(), DEFAULT_SETTINGS).coverage`로 그리면 6행이 양식 순서이고, 아마존 판매 행이 `1,080`(샘플 행 수)과 `2026-09-01 ~ 2026-11-29`, 상품 마스터 기간이 `—`
- 행 수 0인 종류는 `없음`
- `vi.mock('./downloadFile')` 후 `아마존 판매 빈 양식 내려받기`를 누르면 `downloadFile`이 `('SellerDesk_빈양식_amazon_sales.csv', templateCsv('amazon_sales'), 'text/csv;charset=utf-8')`로 불린다
- `상품 마스터 샘플 CSV 내려받기` → `('SellerDesk_샘플_products.csv', toCsv('products', generateSample().products), 'text/csv;charset=utf-8')`
- 6종 모두 두 버튼이 있다(버튼 12개)

샘플 행 수는 `generateSample().amazon_sales.length`로 확인하고 숫자를 짐작해 적지 마라.

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·새 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/components/`에 파일 추가)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib`에 브라우저 다운로드 코드 없음)
3. 결과에 따라 `phases/9-data-screen/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- CSV 글자를 컴포넌트에서 직접 만들지 마라. `templateCsv`, `toCsv`만 쓴다. 이유: 양식과 BOM 규칙이 `lib/sample/csv.ts` 한 곳에 있어야 다시 올릴 때 왕복이 맞는다.
- `downloadFile`을 `src/lib`에 두지 마라. 이유: `lib`는 브라우저 API 없는 순수 함수만 둔다.
- `ExcelDownloadButton`을 고치지 마라. 이유: 이번 범위가 아니고 엑셀 테스트가 그 동작을 고정한다.
- 이 step에서 `/data` 페이지, 설정, 업로드 영역을 만들지 마라. 이유: 다른 step의 범위다.
- `src/lib/`의 함수 동작을 바꾸지 마라.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 이 브랜치에서 고쳤고, 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
