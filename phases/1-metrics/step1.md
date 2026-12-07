# Step 1: format

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/AGENTS.md` (계산할 수 없는 값 `null`은 화면에 "—")
- `/docs/ARCHITECTURE.md` (`lib/format.ts`)
- `/docs/DATA_SPEC.md` (데이터 규칙의 **표시** 줄)
- `/docs/DESIGN.md` (KPI 카드 증감 표시)
- `/src/types/index.ts` (`DateRange`)
- `/src/lib/metrics/period.ts`

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

테스트(`src/lib/format.test.ts`)를 먼저 쓰고 `src/lib/format.ts`를 구현한다. 모든 함수는 `null`, `undefined`, `NaN`, `Infinity`를 받으면 `—`(U+2014)를 돌려준다.

```ts
export const DASH = '—';
export function formatKrw(v: number | null | undefined): string;          // 1234567 → '1,234,567원', -1234 → '-1,234원' (정수로 반올림)
export function formatUsd(v: number | null | undefined): string;          // 1234.5 → '$1,234.50', -12.3 → '-$12.30'
export function formatPercent(rate: number | null | undefined): string;   // 0.3104 → '31.0%', 0.5 → '50.0%' (소수 1자리)
export function formatDays(v: number | null | undefined): string;         // 50 → '50일', 24.6 → '25일' (반올림)
export function formatInt(v: number | null | undefined): string;          // 1234 → '1,234'
export function formatDecimal1(v: number | null | undefined): string;     // 3.214 → '3.2', 1234.56 → '1,234.6'
export function formatChangeRate(rate: number | null | undefined): string; // 0.123 → '+12.3%', -0.045 → '−4.5%', 0 → '+0.0%'
export function formatPointChange(diff: number | null | undefined): string; // 마진율 차이 0.012 → '+1.2%p', -0.012 → '−1.2%p'
export function formatShortDate(date: string | null | undefined): string; // '2026-11-23' → '11/23', '2026-01-05' → '1/5'
export function formatWeek(range: DateRange | null | undefined): string;  // → '11/23~11/29'
```

- 천 단위 구분은 `Intl.NumberFormat('en-US')`로 한다(실행 환경 로캘과 무관하게 같은 결과).
- 증감(`formatChangeRate`, `formatPointChange`)의 음수 기호는 U+2212(`−`)다. 그 밖의 음수는 ASCII 하이픈(`-`)이다.
- `formatShortDate`는 문자열을 잘라서 만든다(`Date`를 쓰지 않는다).
- 이 파일은 표시만 한다. 비율을 계산하거나(나눗셈) 합계를 내지 않는다.

### 테스트 (반드시 포함)

위 주석의 예시 전부, 각 함수의 `null` → `—`, `formatPercent(0)` → `'0.0%'`, `formatKrw(0)` → `'0원'`, `formatPercent(-0.05)` → `'-5.0%'`.

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # format 테스트 포함 전체 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/lib/format.ts`)
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가?
3. 결과에 따라 `phases/1-metrics/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"` (내보낸 함수 이름 포함)
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `toLocaleString()`을 로캘 인자 없이 쓰지 마라. 이유: 실행하는 PC와 CI의 로캘이 달라 결과가 바뀐다.
- 위 목록에 없는 표시 함수를 미리 만들지 마라. 이유: 필요할 때 그 step에서 테스트와 함께 더한다.
- `src/lib/metrics/`의 파일을 고치지 마라. 이유: 이 step은 `format.ts`만 다룬다.
- 기존 테스트를 깨뜨리지 마라
