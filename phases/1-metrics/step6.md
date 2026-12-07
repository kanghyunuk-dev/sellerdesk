# Step 6: review-fixes

PR 리뷰에서 나온 사소한 문제를 고친다. 표시 형식(`format.ts`), 원화 환산(`fx.ts`), 날짜 비교 위치만 다룬다. 계산 규칙은 바꾸지 않는다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 현재 코드와 테스트를 파악하라:

- `/AGENTS.md` (아키텍처 규칙: 날짜는 `src/lib/metrics/period.ts`의 헬퍼로만 계산한다)
- `/docs/DATA_SPEC.md` (계산 규칙, 경계값)
- `/docs/DESIGN.md` (용어 툴팁 예: "소진 예상 24일 < 리드타임 40일 + 안전재고 14일 = 54일")
- `/src/lib/format.ts`, `/src/lib/format.test.ts`
- `/src/lib/metrics/fx.ts`, `/src/lib/metrics/fx.test.ts`
- `/src/lib/metrics/period.ts`, `/src/lib/metrics/period.test.ts`
- `/src/lib/metrics/reorder.ts`, `/src/lib/metrics/dashboard.ts`, `/src/lib/metrics/summary.ts`
- `/src/lib/sample/generate.ts`, `/src/lib/sample/generate.test.ts`

## 작업

각 항목은 테스트를 먼저 고치거나 더한 뒤 구현을 고친다.

### 1. `formatDays`는 소수점을 버린다 (`src/lib/format.ts`)

지금은 반올림해서, 소진 예상 53.57일인 품절 위험 SKU의 근거가 `소진 예상 54일 < 리드타임 40일 + 안전재고 14일`로 나온다(54 < 54처럼 읽힌다). 기준 일수(리드타임 + 안전재고)는 정수이므로 버림이면 표시값이 항상 판정과 맞는다.

- `formatDays`: 유한한 수는 `Math.floor` 후 기존처럼 천 단위 쉼표와 `일`을 붙인다. `null`·`undefined`·`NaN`·`Infinity`는 `—`.
- 테스트: `24.6 → '24일'`(기존 `'25일'` 기대값을 바꾼다), `53.57 → '53일'`, `50 → '50일'`, `1234.9 → '1,234일'`, `null → '—'`.
- `dashboard.ts`(품절 위험 `detail`)와 `summary.ts`(가장 급한 SKU의 `소진 예상`)는 `formatDays`를 그대로 쓰면 된다. 다른 반올림을 따로 넣지 않는다.
- `dashboard.test.ts`, `summary.test.ts`에 이 변경으로 바뀌는 기대 문자열이 있으면 새 규칙에 맞춘다.

### 2. 0으로 반올림되는 증감의 부호 (`src/lib/format.ts`)

지금은 `formatChangeRate(-0.0004)`가 `'−0.0%'`, `formatPointChange(-0.0001)`이 `'−0.0%p'`로 나온다.

- 부호는 표시할 값(소수점 첫째 자리까지 반올림한 퍼센트)으로 정한다. 반올림한 값이 0이면 `0`과 같이 `'+0.0%'`(`formatPointChange`는 `'+0.0%p'`)로 표시한다.
- 테스트: `-0.0004 → '+0.0%'`, `0.0004 → '+0.0%'`, `-0.0006 → '−0.1%'`, `formatPointChange(-0.0001) → '+0.0%p'`. 기존 케이스(`0.123 → '+12.3%'`, `-0.045 → '−4.5%'`, `0 → '+0.0%'`)는 그대로 통과해야 한다.

### 3. `formatShortDate`의 잘못된 입력 (`src/lib/format.ts`)

지금은 `formatShortDate('')`가 `'NaN/NaN'`을 돌려준다.

- `period.ts`의 `isValidDate`가 `false`인 문자열은 `—`를 돌려준다. `Date`는 쓰지 않는다.
- `formatWeek`는 시작일이나 종료일 중 하나라도 `—`이면 `—`(지금과 같다).
- 테스트: `'' → '—'`, `'2026-11' → '—'`, `'2026-02-30' → '—'`, `formatWeek({ start: '2026-11', end: '2026-11-29' }) → '—'`.

### 4. `toKrw`가 `-0`을 돌려주지 않게 한다 (`src/lib/metrics/fx.ts`)

`toKrw(-0.0002, 1400)`은 `Math.round`가 `-0`을 돌려줘 `formatKrw`가 `'-0원'`을 표시한다.

- 결과가 `-0`이면 `0`을 돌려준다. 그 밖의 반올림은 지금처럼 `Math.round`다 (DATA_SPEC과 step 0에 정한 규칙이다).
- 테스트: `Object.is(toKrw(-0.0002, 1400), 0)`이 `true`. 기존 케이스는 그대로 통과해야 한다.

### 5. 날짜 비교를 `period.ts` 헬퍼로 모은다

AGENTS.md는 날짜를 `period.ts`의 헬퍼로만 계산하게 한다. 지금 아래 위치는 `YYYY-MM-DD` 문자열을 `<`, `>`, `>=`, `<=`로 직접 비교한다.

- `src/lib/metrics/reorder.ts`: 가장 최근 `snapshot_date` 찾기, 쿠팡 미납의 `po.expected_date >= baseDate`
- `src/lib/metrics/dashboard.ts`: `findBaseDate`의 `date > baseDate`, `dateCoverage`의 `date < start`, `date > end`
- `src/lib/sample/generate.ts`: `date >= lastWeek.start`, 반복문의 `date <= lastExpectedDate`

고치는 방법:

- `period.ts`에 `compareDates(a: string, b: string): number`를 더한다. `a`가 `b`보다 앞이면 음수, 같으면 `0`, 뒤면 양수다. `period.test.ts`에 테스트를 먼저 쓴다(같은 날, 앞, 뒤, 월·연도 경계).
- 위 위치의 직접 비교를 `compareDates`나 기존 헬퍼(`inRange`, `diffDays`)로 바꾼다. 결과(기준일, 최신 스냅숏, 미납 판정, 커버리지 시작·끝, 샘플 데이터)는 바뀌면 안 된다. 기존 테스트가 그대로 통과해야 한다.
- `period.ts` 안의 구현(`inRange` 등)은 문자열 비교를 써도 된다. 날짜 형식을 아는 곳이 `period.ts` 하나여야 한다는 뜻이다.
- `src/lib/**`의 다른 파일에 날짜 문자열 직접 비교가 더 있으면 같이 바꾼다 (테스트 파일 제외).

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·추가 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (새 파일 없음. `period.ts`에 함수 하나 추가)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`new Date('YYYY-MM-DD')` 금지, lib에서 react·next import 금지)
3. 결과에 따라 `phases/1-metrics/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `src/lib/metrics/sku.ts`의 이익 계산과 `findMissingCostFields`, `dashboard.ts`의 `warnings` 규칙을 바꾸지 마라. 이유: 광고비만 있는 주의 원가 누락 경고는 사용자 결정을 기다리는 별도 문제다.
- 위 1~5 말고 계산 규칙(마진, 손익분기, 발주 수량, 재고 상태, 정렬)을 바꾸지 마라. 이유: DATA_SPEC과 이전 step의 테스트가 정한 값이다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라. 바꿀 수 있는 기대값은 1번의 `formatDays` 반올림과, 그 때문에 바뀌는 근거·요약 문자열뿐이다.
- 패키지를 설치하거나 `package.json`, `package-lock.json`을 바꾸지 마라.
- `src/types/index.ts`, `.gitignore`, `scripts/`, `.claude/`, `.codex/`, `.github/`, `AGENTS.md`, `CLAUDE.md`, `docs/`를 고치지 마라. 이유: 이 step의 범위가 아니다.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지). 이유: 이 브랜치는 이미 push되어 있다.
