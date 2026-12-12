# Step 0: change-arrow

개요 KPI 카드 안에 들어 있는 증감 표시 규칙(▲·▼, 좋아짐·나빠짐, 반올림해 0.0%)을 `src/lib/format.ts`의 순수 함수로 옮긴다. 다음 step에서 KPI 카드와 주간 리포트 결론이 이 함수를 같이 쓴다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DESIGN.md`의 "KPI 카드", "리포트 결론" 절
- `/src/lib/format.ts`, `/src/lib/format.test.ts`
- `/src/components/KpiCard.tsx` (지금 이 규칙이 들어 있는 곳. 이 step에서는 고치지 않는다)
- `/src/components/KpiCard.test.tsx`

## 작업

테스트를 먼저 쓴 뒤 구현한다.

### 1. `formatChangeArrow` (`src/lib/format.ts`)

```ts
export type ChangeTone = 'positive' | 'negative' | 'neutral';

export interface ChangeArrow {
  text: string;
  tone: ChangeTone;
}

export function formatChangeArrow(
  change: number | null | undefined,
  options?: { invert?: boolean; points?: boolean },
): ChangeArrow | null
```

지금 `KpiCard.tsx`의 증감 계산과 같은 동작이어야 한다.

- `change`가 유한한 숫자가 아니면(`null`, `undefined`, `NaN`, `Infinity`, `-Infinity`) `null`을 돌려준다.
- 크기 = `formatPercent(Math.abs(change))`. 크기가 `formatPercent(0)`(`0.0%`)과 같으면 0으로 본다. 이때 text는 크기 그대로(화살표 없음), tone은 `'neutral'`이다.
- 0보다 크면 `▲ ${크기}`, 작으면 `▼ ${크기}`다. 화살표 뒤에 공백 하나를 둔다.
- `points: true`면 text 끝에 `p`를 붙인다(마진율 `%p`). 예: `▲ 0.9%p`, 0이면 `0.0%p`.
- tone: 기본은 증가가 `'positive'`, 감소가 `'negative'`다. `invert: true`면 반대다(광고비는 줄면 좋음).
- text에 "전주 대비"는 넣지 않는다. 붙이는 것은 호출하는 쪽이다.

### 2. 테스트 (`src/lib/format.test.ts`에 `describe('증감 화살표 표시', …)` 추가)

기대값은 객체 전체를 `toEqual`로 비교한다.

| 입력 | 기대값 |
|---|---|
| `0.123` | `{ text: '▲ 12.3%', tone: 'positive' }` |
| `-0.045` | `{ text: '▼ 4.5%', tone: 'negative' }` |
| `0.42, { invert: true }` | `{ text: '▲ 42.0%', tone: 'negative' }` |
| `-0.1, { invert: true }` | `{ text: '▼ 10.0%', tone: 'positive' }` |
| `0.0004` | `{ text: '0.0%', tone: 'neutral' }` |
| `-0.0004` | `{ text: '0.0%', tone: 'neutral' }` (`-0.0%`나 화살표가 나오면 안 된다) |
| `0, { invert: true }` | `{ text: '0.0%', tone: 'neutral' }` |
| `0.009, { points: true }` | `{ text: '▲ 0.9%p', tone: 'positive' }` |
| `-0.0004, { points: true }` | `{ text: '0.0%p', tone: 'neutral' }` |
| `null`, `undefined`, `NaN`, `Infinity`, `-Infinity` | `null` |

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
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib`에서 react·next import 없음)
3. 결과에 따라 `phases/7-report-headline/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `src/components/`, `src/app/`의 파일을 고치지 마라. 이유: 다음 step의 범위다. `KpiCard`는 다음 step에서 이 함수로 바꾼다.
- `formatChangeRate`, `formatPointChange`, `formatPercent` 등 기존 함수의 동작을 바꾸지 마라. 이유: KPI 표, 결론 문장, 3줄 요약, 엑셀이 `+23.3%` 형식을 그대로 쓴다.
- `src/lib/format.ts`에서 react나 next를 import하지 마라. 이유: AGENTS.md CRITICAL 규칙이고 ESLint로 막혀 있다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 이 브랜치에서 고쳤고, 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
