# Step 4: store-settings

설정 값의 범위를 검사하는 `validateSettings`와, 데이터와 설정을 브라우저(IndexedDB)에 저장하는 `src/lib/store.ts`를 만든다. 다음 phase의 DataProvider가 시작할 때 `load()`, 업로드·설정 변경 뒤 `save()`, [내 데이터 지우기]에서 `clear()`를 부른다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "데이터 규칙"(설정 기본값과 범위) 절
- `/docs/ARCHITECTURE.md`의 "모듈 경계"(lib/metrics, lib/store), "상태 관리", "오류 처리", "테스트" 절
- `/docs/ADR.md`의 ADR-003
- `/src/types/index.ts` (`Dataset`, `Settings`, `FileKind`)
- `/src/lib/metrics/settings.ts`, `/src/lib/metrics/settings.test.ts`
- `/src/lib/import/schema.ts` (`FILE_KINDS`)
- `node_modules/idb-keyval`의 타입(`get`, `set`, `del`). 이미 설치돼 있다

## 작업

테스트를 먼저 쓴 뒤 구현한다.

### 1. 설정 범위 검사 (`src/lib/metrics/settings.ts`)

```ts
import type { Settings } from '@/types';

export const DEFAULT_SETTINGS: Settings;   // 지금 값 그대로

export const SETTING_LIMITS: Readonly<Record<keyof Settings, { min: number; max: number; integer: boolean }>>;

export function validateSettings(s: Settings): string | null
```

- `SETTING_LIMITS`: 환율 `fx_krw_per_usd` 500~3,000(소수 허용), 안전재고 `safety_days` 0~90(정수), 목표 보유일 `target_days` 7~180(정수). 양 끝을 포함한다. 다음 phase의 설정 입력 도움말("기본값 1,400 · 범위 500~3,000")이 이 값을 쓴다.
- `validateSettings`는 `fx_krw_per_usd` → `safety_days` → `target_days` 순서로 보고 처음 틀린 값의 사유를 돌려준다. 모두 맞으면 `null`.
  - 환율: `500~3,000 사이의 숫자를 입력해 주세요`
  - 안전재고: `0~90 사이의 정수를 입력해 주세요`
  - 목표 보유일: `7~180 사이의 정수를 입력해 주세요`
- 틀린 값: 숫자 타입이 아님, `NaN`, `Infinity`, 범위 밖, 정수여야 하는데 소수. `store.ts`가 저장된(모양을 모르는) 값을 이 함수로 검사하므로 `typeof`도 본다.

### 2. 브라우저 저장 (`src/lib/store.ts`)

```ts
import type { Dataset, Settings } from '@/types';

export const STORE_KEY = 'sellerdesk';

export function load(): Promise<{ dataset: Dataset; settings: Settings } | null>
export function save(dataset: Dataset, settings: Settings): Promise<boolean>
export function clear(): Promise<void>
```

- `idb-keyval`의 `get`·`set`·`del`로 키 `STORE_KEY`에 레코드 하나 `{ v: 1, dataset, settings }`를 둔다(ADR-003).
- `load()`: 저장된 값이 아래를 모두 만족할 때만 `{ dataset, settings }`를 돌려주고, 아니면 `null`이다.
  - 객체이고 `v === 1`
  - `dataset`이 객체이고 `FILE_KINDS` 6종이 모두 배열
  - `settings`가 객체이고 `validateSettings(settings) === null`
  - 돌려주는 `dataset`은 6종 키만, `settings`는 세 필드만 담은 새 객체다(저장된 값에 다른 키가 있어도 옮기지 않는다).
  - 행 하나하나의 모양은 검사하지 않는다. 저장되는 행은 `importFile`이 검사한 행뿐이다.
- `save()`: 성공하면 `true`, 실패하면 `false`.
- `clear()`: 실패해도 그냥 끝난다.
- 세 함수 모두 예외를 던지지 않는다. `idb-keyval`이 거부된 Promise를 돌려주거나 동기적으로 던져도(IndexedDB가 없는 환경) 결과로 바꾼다.

### 3. 테스트

`src/lib/metrics/settings.test.ts`에 추가:
- `validateSettings(DEFAULT_SETTINGS)` → `null`
- 경계값: 환율 500·3,000·1,385.5 → `null` / 499.9·3,001·`NaN`·`Infinity` → 환율 사유
- 안전재고 0·90 → `null` / -1·91·14.5 → 안전재고 사유
- 목표 보유일 7·180 → `null` / 6·181·60.5 → 목표 보유일 사유
- 환율과 안전재고가 모두 틀리면 환율 사유(검사 순서)
- 숫자가 아닌 값(`'1400'`을 `as unknown as Settings`로 넣음) → 환율 사유

`src/lib/store.test.ts` (node 환경, `vi.mock('idb-keyval', () => ({ get: vi.fn(), set: vi.fn(), del: vi.fn() }))`):
- `load()`: 저장된 값이 없음(`undefined`) → `null`
- `load()`: 정상 레코드 → `{ dataset, settings }`와 `toEqual`. 레코드에 다른 키(`extra`)가 있어도 결과에는 없다
- `load()`: `v: 2`, `dataset` 없음, 6종 중 하나가 없음, 한 종류가 배열이 아님, `settings` 없음, 환율 100 → 모두 `null`
- `load()`: `get`이 거부 → `null`. `get`이 동기적으로 던짐 → `null`(예외가 밖으로 나오지 않음)
- `save()`: `set`이 `(STORE_KEY, { v: 1, dataset, settings })`로 불리고 `true`. `set`이 거부 → `false`. 동기적으로 던짐 → `false`
- `clear()`: `del`이 `STORE_KEY`로 불린다. `del`이 거부해도 예외 없이 끝난다

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·새 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/lib/store.ts` 하나, 설정 검사는 `src/lib/metrics/settings.ts`)
   - ADR 기술 스택을 벗어나지 않았는가? (idb-keyval만 쓰고 패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib`에서 react·next import 없음)
3. 결과에 따라 `phases/8-csv-import/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `localStorage`, `sessionStorage`나 `idb-keyval` 말고 다른 저장소를 쓰지 마라. 이유: ADR-003이 IndexedDB 레코드 하나로 정했고, 저장 코드는 `store.ts` 한 곳에만 둔다.
- 레코드 모양(`{ v: 1, dataset, settings }`)이나 키를 바꾸지 마라. 이유: 저장 데이터 구조는 바꾸면 이전에 저장한 사용자의 데이터를 못 읽는다.
- 범위 밖 설정을 기본값으로 바꿔 끼우거나 범위 안으로 잘라 저장하지 마라. 이유: DATA_SPEC은 범위 밖이면 저장하지 않고 사유를 보여 주도록 정했다.
- `DEFAULT_SETTINGS`의 값을 바꾸지 마라. 이유: 샘플 화면의 수치와 테스트가 이 값을 쓴다.
- `src/components/`, `src/app/`의 파일을 고치지 마라. `DataProvider`에 저장을 연결하지 마라. 이유: 화면과 Provider는 다음 phase의 범위다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 이 브랜치에서 고쳤고, 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
