# Step 2: apply-import

읽은 결과(`ImportResult[]`)를 데이터셋에 반영하는 `applyImport`를 만든다. 그리고 개요 계산 안에 있는 종류별 행 수·기간 계산을 `coverageOf`로 꺼낸다. 다음 phase의 업로드 결과 카드(파일 하나의 기간)와 보유 데이터 현황 표가 같은 함수를 쓰게 하려는 것이다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "데이터 규칙"(업로드), "입력 검증"(반영) 절
- `/docs/ARCHITECTURE.md`의 "모듈 경계", "데이터 흐름", "오류 처리" 절
- `/src/types/index.ts` (`Dataset`, `ImportResult`, `AnyRecord`, `RecordByKind`, `Coverage`, `DashboardModel`)
- `/src/lib/import/schema.ts`, `/src/lib/import/read.ts`와 테스트 (이전 step: `FILE_KINDS`, `importFile`. `file_error === null`이면 `kind !== null`이고 `rows.length > 0`이다)
- `/src/lib/metrics/dashboard.ts`의 `dateCoverage`와 `computeDashboard`의 `coverage`
- `/src/lib/metrics/dashboard.test.ts`의 `coverage` 테스트

## 작업

테스트를 먼저 쓴 뒤 구현한다.

### 1. `applyImport` (`src/lib/import/apply.ts`)

```ts
import type { Dataset, ImportResult } from '@/types';

export function emptyDataset(): Dataset          // 6종 모두 빈 배열인 새 객체
export function applyImport(base: Dataset | null, results: readonly ImportResult[]): Dataset
```

- 시작점은 `base`, `base`가 `null`이면 `emptyDataset()`이다. 샘플 모드에서는 호출하는 쪽이 `null`을 넘겨 샘플을 비운다.
- `file_error === null`인 결과만 반영한다. 파일 오류가 있으면 `rows`가 있어도 무시한다.
- 같은 종류는 통째로 교체한다. 한 번에 같은 종류 파일이 여러 개면 `results` 순서대로 행을 이어 붙여 교체한다.
- 결과에 없는 종류는 `base`의 값을 그대로 둔다.
- `base`와 `results`를 바꾸지 않는다(새 객체와 새 배열을 돌려준다).
- 예외를 던지지 않는다.

### 2. `coverageOf` (`src/lib/metrics/coverage.ts`)

```ts
import type { AnyRecord, Coverage, FileKind } from '@/types';

export function coverageOf(kind: FileKind, rows: readonly AnyRecord[]): Coverage[FileKind]
```

- 지금 `dashboard.ts`의 `dateCoverage`와 `coverage` 객체에 있는 규칙을 그대로 옮긴다: `rows`는 행 수, `start`·`end`는 기간 날짜의 최소·최대. 행이 없으면 `null`.
- 기간 날짜: `amazon_sales`·`amazon_ads` = `date`, `amazon_settlement` = `posted_date`, `inventory` = `snapshot_date`, `coupang_po` = `expected_date`. `products`는 기간이 없어 언제나 `start: null`, `end: null`이다.
- 날짜 비교는 `compareDates`를 쓴다.
- `computeDashboard`는 6종 모두 `coverageOf`로 `coverage`를 만든다. `dateCoverage`는 지운다. 계산 결과는 지금과 같아야 한다(기존 `coverage` 테스트를 고치지 않고 통과).

### 3. 테스트

`src/lib/import/apply.test.ts`:
- `base: null` + 정상 `products` 결과 → `products`만 그 행이고 나머지 5종은 `[]`
- `base: null` + 결과 없음 → `emptyDataset()`과 같다
- `base`에 판매·광고가 있을 때 판매 파일 두 개(순서 A, B) → 판매는 A 행 + B 행 순서, 광고는 `base` 그대로
- `file_error`가 있는 결과(행이 들어 있어도)는 무시한다. 정상 결과와 섞여 있으면 정상만 반영된다
- `base`와 `results`가 바뀌지 않는다(호출 전에 `structuredClone`으로 떠 둔 값과 호출 뒤 값이 `toEqual`)
- `emptyDataset()`을 두 번 부르면 서로 다른 객체다(한쪽 배열에 넣어도 다른 쪽은 빈 배열)

`src/lib/metrics/coverage.test.ts`:
- 종류마다 정해진 날짜 필드로 기간을 구한다. 예: 판매 3행(`2026-11-03`, `2026-11-01`, `2026-11-29`) → `{ rows: 3, start: '2026-11-01', end: '2026-11-29' }`
- 쿠팡 발주는 `received_date`가 아니라 `expected_date`로 구한다
- 정산은 `posted_date`로 구한다
- `products` 2행 → `{ rows: 2, start: null, end: null }`
- 빈 배열 → `{ rows: 0, start: null, end: null }`

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·새 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/lib/import/`, `src/lib/metrics/` 안에만 새 파일)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (예외를 던지지 않음, 날짜는 `period.ts` 헬퍼, `src/lib`에서 react·next import 없음)
3. 결과에 따라 `phases/8-csv-import/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 같은 종류의 기존 행과 새 행을 날짜별로 합치지 마라. 이유: PRD MVP 제외 사항이고, DATA_SPEC은 같은 종류를 통째로 교체하도록 정했다.
- `file_error`가 있는 결과를 반영하지 마라. 이유: 모든 행이 틀린 파일이 기존 데이터를 빈 데이터로 덮어쓴다.
- `base`나 `results`의 배열에 `push`하지 마라. 이유: 호출하는 쪽(다음 phase의 DataProvider)이 이전 데이터셋을 React 상태로 들고 있다. 바꾸면 화면이 갱신되지 않거나 저장 전 데이터가 바뀐다.
- `computeDashboard`의 `coverage` 말고 다른 계산을 바꾸지 마라. 기존 `dashboard.test.ts`의 기대값을 고치지 마라. 이유: 이 step은 함수를 꺼내는 것뿐이고 결과는 같아야 한다.
- `src/components/`, `src/app/`의 파일을 고치지 마라. 이유: 화면은 다음 phase의 범위다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 이 브랜치에서 고쳤고, 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
