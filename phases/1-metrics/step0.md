# Step 0: period-fx

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/AGENTS.md` (CRITICAL: 날짜는 `period.ts` 헬퍼로만 계산, KRW 환산은 `toKrw`로만)
- `/docs/ARCHITECTURE.md`
- `/docs/DATA_SPEC.md` (데이터 규칙: 기준일, 직전 완성 주)
- `/docs/ADR.md` (ADR-011)
- `/src/types/index.ts` (`DateRange`)
- `/vitest.config.mts`, `/eslint.config.mjs`

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

테스트를 먼저 쓰고(`period.test.ts`, `fx.test.ts`), 그다음 구현한다.

### `src/lib/metrics/period.ts`

날짜는 모두 `YYYY-MM-DD` 문자열이다. 시그니처:

```ts
export function isValidDate(s: string): boolean;              // 형식이 YYYY-MM-DD이고 달력에 있는 날짜인가
export function addDays(date: string, days: number): string;  // 음수 가능
export function diffDays(a: string, b: string): number;       // a − b (일)
export function dayOfWeek(date: string): number;              // 0 = 일요일 … 6 = 토요일
export function lastCompleteWeek(baseDate: string): DateRange; // 직전 완성 주 (월~일)
export function previousWeek(range: DateRange): DateRange;    // 7일 앞의 주
export function inRange(date: string, range: DateRange): boolean; // 양 끝 포함
```

- **직전 완성 주**: 한 주는 월요일~일요일이다. 기준일이 일요일이면 그 주(기준일 − 6일 ~ 기준일), 아니면 기준일이 속한 주의 바로 앞 주다.
- 구현 규칙: 문자열을 정규식으로 연·월·일 숫자로 나누고 `Date.UTC(y, m - 1, d)`와 `getUTC*` 메서드로만 계산한다.
- `inRange`는 문자열 비교로 해도 된다(`YYYY-MM-DD`는 사전 순서 = 날짜 순서).

### `src/lib/metrics/fx.ts`

```ts
export function toKrw(usd: number, fxKrwPerUsd: number): number; // Math.round(usd × fx), 원 단위
```

### 테스트 (반드시 포함)

- `lastCompleteWeek('2026-11-29')`(일요일) → `{ start: '2026-11-23', end: '2026-11-29' }`
- `lastCompleteWeek('2026-11-30')`(월요일)과 `lastCompleteWeek('2026-12-05')`(토요일) → `{ start: '2026-11-23', end: '2026-11-29' }`
- `previousWeek({ start: '2026-11-23', end: '2026-11-29' })` → `{ start: '2026-11-16', end: '2026-11-22' }`
- `addDays`: 월말(`2026-01-31` + 1 → `2026-02-01`), 연말(`2026-12-31` + 1 → `2027-01-01`), 윤년(`2028-02-28` + 1 → `2028-02-29`), 음수(`2026-03-01` − 1 → `2026-02-28`)
- `diffDays('2026-11-29', '2026-11-25')` → 4, `diffDays('2027-01-01', '2026-12-31')` → 1
- `dayOfWeek('2026-11-29')` → 0, `dayOfWeek('2026-11-23')` → 1
- `isValidDate`: `2026-02-29` false, `2028-02-29` true, `2026-13-01` false, `2026/11/29` false, `2026-1-5` false
- `inRange`: 양 끝 포함
- `toKrw(1349.15, 1400)` → `1888810`, `toKrw(1049.15, 1400)` → `1468810`, `toKrw(1999, 1400)` → `2798600`

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # period·fx 테스트 포함 전체 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/lib/metrics/`)
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가?
3. 결과에 따라 `phases/1-metrics/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"` (내보낸 함수 이름 포함)
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `new Date('YYYY-MM-DD')`처럼 문자열로 `Date`를 만들지 마라. `getDate()`, `getDay()` 같은 로컬 시간 메서드도 쓰지 마라. 이유: 시간대에 따라 하루가 밀린다 (AGENTS.md CRITICAL).
- `Date.now()`나 오늘 날짜를 쓰지 마라. 이유: 기준일은 오늘이 아니라 데이터의 마지막 날짜다.
- 날짜 라이브러리(date-fns, dayjs 등)를 설치하지 마라. 이유: ADR 의존성 목록 밖이다.
- `src/lib/metrics/index.ts` 같은 모음(barrel) 파일을 만들지 마라. 이유: 문서에 없는 파일이고, 다른 모듈은 파일 경로로 직접 import한다.
- 기존 테스트를 깨뜨리지 마라
