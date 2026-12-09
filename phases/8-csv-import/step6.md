# Step 6: review-fixes

두 번째 리뷰에서 나온 문제 두 가지를 고친다. 사용자가 고치기로 정한 것이다.

1. 쉼표를 소수점으로 쓴 금액(`12,5`)이 쉼표가 지워져 오류 없이 `125`로 들어간다. 매출·마진이 10배로 틀린다.
2. 브라우저에 저장된 데이터의 행 모양이 틀려도 `load()`가 그대로 돌려줘 계산에서 앱이 오류 화면으로 간다. 이제 `load()`는 "저장된 값 없음"과 "저장된 값이 깨짐"을 나눠 돌려준다. 깨졌을 때 화면은 다음 phase에서 만든다(샘플을 넣지 않고 빈 데이터로 시작해 안내한다).

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "입력 검증" 절 (이 브랜치에서 int·money의 쉼표 규칙을 고쳤다)
- `/docs/ARCHITECTURE.md`의 "모듈 경계"(lib/store), "데이터 흐름", "오류 처리" 절 (이 브랜치에서 `load()` 결과를 바꿨다)
- `/docs/PRD.md`의 "상태별 화면" 절 ("저장된 데이터를 읽지 못함" 행)
- `/src/lib/import/values.ts`, `/src/lib/import/values.test.ts`
- `/src/lib/import/schema.ts` (`COLUMNS`, `FILE_KINDS`, `ValueType`)
- `/src/lib/store.ts`, `/src/lib/store.test.ts`
- `/src/lib/metrics/period.ts` (`isValidDate`)
- `/src/lib/sample/generate.ts` (`generateSample`)

## 작업

테스트를 먼저 고치거나 더한 뒤 구현한다.

### 1. 쉼표는 천 단위 구분일 때만 (`src/lib/import/values.ts`)

- `int`: 쉼표가 없으면 지금처럼 숫자만. 쉼표가 있으면 `1,234`·`1,234,567`처럼 앞이 1~3자리이고 쉼표 뒤가 모두 정확히 3자리일 때만 허용하고, 쉼표를 지워 읽는다. 그 밖(`12,5`, `1,2,3`, `1234,567`, `,123`, `123,`)은 오류다. `Number.isSafeInteger` 검사는 그대로 둔다.
- `money`·`signed_money`: `$`, `₩`, `원`, 공백을 먼저 지운다. 남은 글자의 정수 부분(부호와 소수점 사이)에 같은 쉼표 규칙을 적용한다. 소수 부분에 쉼표가 있으면 오류다. 예: `$1,234.56` → `1234.56`, `-1,234.5`(signed) → `-1234.5`, `12,5`·`1.234,56`·`1,23.4` → 오류.
- `rate`, `date` 등 다른 타입은 바꾸지 않는다.

### 2. `load()` 결과 나누기와 행 검사 (`src/lib/store.ts`)

```ts
import type { Dataset, Settings } from '@/types';

export type LoadResult =
  | { status: 'empty' }
  | { status: 'invalid' }
  | { status: 'ok'; dataset: Dataset; settings: Settings };

export function load(): Promise<LoadResult>
```

- 저장된 값이 없으면(`undefined`) `{ status: 'empty' }`.
- `get`이 거부되거나 동기적으로 던지면 `{ status: 'empty' }`. 이유: 깨진 데이터가 있다는 근거가 없다. 저장 자체가 안 되는 환경이면 다음 phase의 저장 실패 안내가 알린다.
- 값이 있는데 아래 중 하나라도 틀리면 `{ status: 'invalid' }`:
  - 객체이고 `v === 1` (`v`가 다른 값이나 객체가 아닌 값도 `invalid`)
  - `dataset`이 객체이고 `FILE_KINDS` 6종이 모두 배열
  - **새로 추가**: 모든 행이 객체이고, `COLUMNS[kind]`의 필드마다 값이 맞는 타입이다.
    - `null`은 선택 컬럼(`required: false`)에만 된다.
    - `text`: 문자열.
    - `int`: 0 이상의 안전한 정수(`Number.isSafeInteger`).
    - `money`: 0 이상의 유한한 숫자. `signed_money`: 유한한 숫자.
    - `rate`: 0 이상 1 미만의 숫자.
    - `date`: `isValidDate`가 참인 문자열.
    - `amount_type`: `sales`·`referral_fee`·`fba_fee`·`refund`·`other` 중 하나.
    - 양식에 없는 필드가 더 있어도 된다(검사하지 않고 그대로 둔다).
  - `settings`가 객체이고 `validateSettings`가 `null`
- 모두 맞으면 `{ status: 'ok', dataset, settings }`. 지금처럼 `dataset`은 6종 키만, `settings`는 세 필드만 담은 새 객체다.
- `save()`, `clear()`, 레코드 모양 `{ v: 1, dataset, settings }`, `STORE_KEY`는 바꾸지 않는다.
- 예외를 던지지 않는다.

### 3. 테스트

`src/lib/import/values.test.ts`에 추가:
- int `'1,234,567'` → `1234567`, `'1234'` → `1234` / `'12,5'`, `'1,2,3'`, `'1234,567'`, `',123'`, `'123,'` → 오류
- money `'$1,234.56'` → `1234.56`, `'₩1,200,000'` → `1200000` / `'12,5'`, `'1.234,56'`, `'1,23.4'` → 오류
- signed_money `'-1,234.5'` → `-1234.5` / `'-12,5'` → 오류

`src/lib/store.test.ts`:
- `load()`가 돌려주는 값이 바뀌었으므로 기존 `load` 테스트의 기대값을 새 결과에 맞춘다: 저장된 값 없음·조회 거부·동기 예외 → `{ status: 'empty' }`, 모양이 틀린 경우 → `{ status: 'invalid' }`, 정상 → `{ status: 'ok', dataset, settings }`. 검사하는 경우의 수는 줄이지 않는다.
- 행 검사 추가(모두 `{ status: 'invalid' }`): 판매 행이 `null`, 판매 행의 `units_ordered`가 문자열 `'2'`, 필수 필드(`sku`)가 빠짐, 필수 필드가 `null`, 정산 `amount_type`이 `'fee'`, 판매 `date`가 `'2026-02-30'`, 금액이 `NaN`, 판매 금액이 음수
- 선택 필드가 `null`인 상품 행(공장 단가 등 모두 `null`)과 음수 정산 금액은 `ok`
- `generateSample()`로 만든 데이터셋과 `DEFAULT_SETTINGS`를 저장된 레코드로 넣으면 `ok`이고 `dataset`이 그 데이터셋과 `toEqual`(우리가 저장하는 데이터가 검사를 통과하는지 확인)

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
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib/import`와 `store.ts`는 예외를 던지지 않음, `new Date('YYYY-MM-DD')` 없음)
3. 결과에 따라 `phases/8-csv-import/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 깨진 레코드를 `load()` 안에서 지우거나(`del`) 고쳐 쓰지 마라. 이유: 사용자가 다시 올리면 `save()`가 덮어쓰고, [내 데이터 지우기]로도 지울 수 있다. 읽기 함수가 데이터를 지우면 되돌릴 수 없다.
- `load()`가 `invalid`일 때 샘플을 돌려주지 마라. 이유: 사용자가 정한 동작은 샘플을 넣지 않고 빈 데이터로 안내하는 것이다(PRD 상태별 화면). 화면 처리는 다음 phase가 한다.
- 레코드 모양(`{ v: 1, dataset, settings }`)이나 `STORE_KEY`를 바꾸지 마라. 이유: 이미 저장한 데이터를 못 읽게 된다.
- 쉼표 말고 다른 숫자 읽기 규칙(지수 오류, 음수 규칙, `rate`)을 바꾸지 마라. 이유: 이번 범위가 아니고 기존 테스트가 정한 동작이다.
- `src/components/`, `src/app/`의 파일을 고치지 마라. `DataProvider`는 아직 `load()`를 부르지 않는다. 이유: 화면과 Provider는 다음 phase의 범위다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 이 브랜치에서 고쳤고, 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 검사하는 경우의 수를 줄이지 마라. `load` 기대값을 바꾸는 것은 결과 모양이 바뀌었기 때문이다.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
