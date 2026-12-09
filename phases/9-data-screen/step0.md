# Step 0: data-provider

`DataProvider`가 브라우저 저장(`src/lib/store.ts`)과 CSV 가져오기(`src/lib/import/`)를 쓰도록 바꾼다. 지금은 늘 샘플만 만든다. 이 step이 끝나면 시작할 때 저장된 데이터를 불러오고, 업로드·설정 변경·초기화를 제공한다. 화면(업로드 영역, 설정, 알림 띠)은 다음 step들에서 만든다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/ARCHITECTURE.md`의 "모듈 경계"(lib/import, lib/store, components/DataProvider), "데이터 흐름", "상태 관리", "오류 처리" 절
- `/docs/PRD.md`의 "F4 업로드", "F5 설정·초기화", "상태별 화면" 절
- `/src/components/DataProvider.tsx`, `/src/components/DataProvider.test.tsx`
- `/src/lib/store.ts` (`load`가 `{ status: 'empty' | 'invalid' | 'ok' }`를 돌려준다, `save`, `clear`)
- `/src/lib/import/read.ts` (`importFile`, `FILE_ERRORS`), `/src/lib/import/apply.ts` (`applyImport`, `emptyDataset`)
- `/src/lib/metrics/settings.ts` (`DEFAULT_SETTINGS`, `validateSettings`)
- `/src/lib/sample/csv.ts` (`toCsv`, 테스트에서 CSV 파일을 만들 때)
- `useData`를 mock하는 기존 테스트 9개: `/src/app/page.test.tsx`, `/src/app/sku/page.test.tsx`, `/src/app/inventory/page.test.tsx`, `/src/app/report/page.test.tsx`, `/src/components/AppShell.test.tsx`, `/src/components/ExcelDownloadButton.test.tsx`, `/src/components/SampleBanner.test.tsx`, `/src/components/Sidebar.test.tsx`, `/src/components/TermTooltip.test.tsx`

## 작업

테스트를 먼저 쓴 뒤 구현한다.

### 1. `DataContextValue` (`src/components/DataProvider.tsx`)

```ts
export interface DataContextValue {
  ready: boolean;
  mode: 'sample' | 'user';
  dataset: Dataset | null;
  settings: Settings;
  model: DashboardModel | null;
  upload: (files: File[]) => Promise<ImportResult[]>;
  updateSettings: (settings: Settings) => string | null;
  reset: () => Promise<void>;
  storageError: boolean;
  loadError: boolean;
}
```

`aiComment`·`setAiComment`(ARCHITECTURE에 있음)는 5순위라 이번에 만들지 않는다.

### 2. 시작

- 서버 렌더링과 첫 렌더링 값은 지금처럼 `ready: false`, `mode: 'sample'`, `dataset: null`, `settings: DEFAULT_SETTINGS`, `model: null`이고 `storageError: false`, `loadError: false`다.
- 마운트 뒤 `load()`를 한 번 부른다(언마운트되면 결과를 버린다).
  - `ok` → `mode: 'user'`, 저장된 `dataset`과 `settings`.
  - `empty` → `mode: 'sample'`, `generateSample()`, `DEFAULT_SETTINGS`. 샘플은 저장하지 않는다.
  - `invalid` → `mode: 'user'`, `emptyDataset()`, `DEFAULT_SETTINGS`, `loadError: true`. 샘플을 넣지 않는다(PRD 상태별 화면 "저장된 데이터를 읽지 못함").
- 시작할 때는 `save()`를 부르지 않는다.
- `model`은 지금처럼 `dataset`이 있으면 `computeDashboard(dataset, settings)`이고, `ready`는 `model !== null`이다.

### 3. `upload(files)`

- 파일마다 `new Uint8Array(await file.arrayBuffer())`로 바이트를 읽어 `importFile({ name: file.name, bytes })`를 부른다. 결과는 `files` 순서와 같다. 바이트를 읽지 못한 파일은 `{ file_name: file.name, kind: null, rows: [], errors: [], file_error: FILE_ERRORS.notCsv }`다.
- `file_error === null`인 결과가 하나라도 있으면:
  - 다음 데이터셋 = `applyImport(mode === 'sample' ? null : dataset, results)`. 샘플 모드면 샘플을 비우고 올린 것만 남긴다.
  - `dataset`을 바꾸고 `mode: 'user'`, `loadError: false`로 한다.
  - `save(다음 데이터셋, settings)`가 `false`면 `storageError: true`.
- 하나도 반영되지 않으면 상태를 바꾸지 않고 `save()`도 부르지 않는다.
- 결과 배열을 돌려준다. 예외를 던지지 않는다.
- 업로드가 끝나는 시점의 최신 `dataset`·`mode`·`settings`를 쓴다(렌더링 때 잡힌 오래된 값을 쓰지 않는다).

### 4. `updateSettings(next)`

- `validateSettings(next)`가 사유를 돌려주면 그 사유를 그대로 돌려주고 아무것도 바꾸지 않는다.
- 맞으면 `settings`를 바꾸고 `null`을 돌려준다. `model`은 바뀐 설정으로 다시 계산된다.
- `mode: 'user'`이고 `dataset`이 있으면 `save(dataset, next)`를 부른다(기다리지 않아도 된다). `false`면 `storageError: true`, `true`면 `loadError: false`.
- `mode: 'sample'`이면 저장하지 않는다(PRD F5: 저장하면 샘플이 내 데이터가 된다).

### 5. `reset()`

- `await clear()` 뒤 `mode: 'sample'`, `generateSample()`, `DEFAULT_SETTINGS`, `loadError: false`. `storageError`는 그대로 둔다.

### 6. 다른 테스트의 mock 값 고치기

`DataContextValue`에 필드가 늘어 `npm run build`의 타입 검사가 위 9개 테스트 파일의 mock 값에서 실패한다. 각 파일의 mock 값에 `upload: async () => []`, `updateSettings: () => null`, `reset: async () => {}`, `storageError: false`, `loadError: false`를 더한다(`vi.fn()`도 된다). 기존 기대값은 바꾸지 않는다.

### 7. 테스트 (`src/components/DataProvider.test.tsx`)

`vi.mock('@/lib/store', () => ({ load: vi.fn(), save: vi.fn(), clear: vi.fn() }))`로 저장소를 mock한다. CSV 파일은 `new File([toCsv(kind, rows)], '<kind>.csv', { type: 'text/csv' })`로 만든다.

- 서버 렌더링 첫 값: 위 2의 값(함수 필드는 `expect.any(Function)`)
- `load` → `empty`: 샘플 모드, 기준일 `2026-11-29`, 확인 필요 3건, `loadError: false`, `save` 호출 없음
- `load` → `ok`(환율 2,000인 설정): 내 데이터 모드, 그 데이터셋과 설정
- `load` → `invalid`: 내 데이터 모드, `dataset`이 `emptyDataset()`과 같음, 기본 설정, `loadError: true`, `model.base_date`가 `null`
- 샘플 모드에서 상품 마스터 CSV 하나 업로드: 결과 1개(`file_error: null`), 내 데이터 모드, `products`만 그 행이고 나머지 5종은 `[]`, `save`가 그 데이터셋과 설정으로 한 번 불림
- 내 데이터 모드에서 판매 CSV 업로드: 판매만 바뀌고 나머지 종류는 그대로
- `.xlsx` 파일만 업로드: 결과의 `file_error`가 `FILE_ERRORS.notCsv`, 모드·데이터 그대로, `save` 호출 없음
- `save`가 `false`: `storageError: true`
- `invalid`로 시작한 뒤 정상 업로드: `loadError: false`
- `updateSettings`에 환율 100: 사유 문자열을 돌려주고 설정 그대로, `save` 호출 없음
- 샘플 모드 `updateSettings`(환율 2,000): 설정이 바뀌고 `model`의 매출이 바뀜, `save` 호출 없음
- 내 데이터 모드 `updateSettings`: `save`가 데이터셋과 새 설정으로 불림
- `reset`: `clear` 호출, 샘플 모드, 기본 설정, `loadError: false`
- 기존 테스트 두 개(같은 값이면 Context 값 재사용, Provider 밖 오류)는 유지한다

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·새 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (새 폴더 없음)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (계산은 `lib`, React 상태는 `DataProvider` 하나, 브라우저 저장은 `lib/store.ts`로만)
3. 결과에 따라 `phases/9-data-screen/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `idb-keyval`을 컴포넌트에서 직접 import하지 마라. 이유: 브라우저 저장은 `lib/store.ts` 한 곳에만 둔다(ADR-003).
- 샘플 모드에서 `save()`를 부르지 마라(시작, 설정 변경 모두). 이유: 저장하면 다음에 열 때 샘플이 내 데이터로 보인다.
- `load()`가 `invalid`일 때 샘플을 넣지 마라. 깨진 레코드를 지우지 마라. 이유: 사용자가 정한 동작은 빈 데이터로 안내하는 것이다. 다시 올리면 덮어쓰고, [내 데이터 지우기]로 지울 수 있다.
- 하나도 반영되지 않은 업로드로 데이터나 모드를 바꾸지 마라. 이유: 실패한 파일만 올렸는데 샘플이 사라지면 안 된다(BROWSER_TESTING S8).
- 알림 띠, 업로드 영역, 설정 칸 등 화면을 이 step에서 만들지 마라. 이유: 다음 step들의 범위다.
- `aiComment`를 만들지 마라. 이유: 5순위 범위다.
- `src/lib/`의 함수 동작을 바꾸지 마라. 이유: 가져오기·저장·계산은 앞 phase에서 끝났고 테스트로 고정돼 있다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 이 브랜치에서 고쳤고, 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
