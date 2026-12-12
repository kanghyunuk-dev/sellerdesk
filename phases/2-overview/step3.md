# Step 3: review-fixes

PR 리뷰에서 나온 사소한 문제를 고친다. KPI 증감 표시, 0에 가까운 음수 퍼센트, 목록 key, Context 값, falsy 렌더링만 다룬다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 현재 코드와 테스트를 파악하라:

- `/docs/DESIGN.md` (KPI 카드의 증감 한 줄, 증감 색 규칙)
- `/src/lib/format.ts`, `/src/lib/format.test.ts`
- `/src/components/KpiCard.tsx`, `/src/components/KpiCard.test.tsx`
- `/src/app/page.tsx`, `/src/app/page.test.tsx`
- `/src/components/WarningBox.tsx`, `/src/components/WarningBox.test.tsx`
- `/src/components/DataProvider.tsx`, `/src/components/DataProvider.test.tsx`
- `/src/components/Card.tsx`, `/src/components/EmptyState.tsx`, `/src/components/PageHeader.tsx`와 각 테스트

## 작업

각 항목은 테스트를 먼저 고치거나 더한 뒤 구현을 고친다.

### 1. KPI 증감의 화살표·색을 표시값과 맞춘다 (`src/components/KpiCard.tsx`)

지금은 화살표와 색을 반올림 전 `change`의 부호로 정하고, 숫자는 소수점 첫째 자리로 반올림해 표시한다. 그래서 `0.0004`가 초록색 `▲ 0.0% 전주 대비`로 나온다.

- 표시할 크기(`formatPercent(Math.abs(change))`)가 `formatPercent(0)`과 같으면 `change`가 0인 것처럼 다룬다: 화살표 없이 `0.0% 전주 대비`(마진율은 `0.0%p 전주 대비`), 색 `text-neutral-500`.
- 그 밖에는 지금 규칙 그대로다(증가 `▲`, 감소 `▼`, 좋아지면 `text-emerald-700`, 나빠지면 `text-red-600`, `invert`면 감소가 좋아진 것).
- 테스트: `change 0.0004` → `0.0% 전주 대비`, `text-neutral-500` / `kind 'pp'`, `change -0.0003` → `0.0%p 전주 대비`, `text-neutral-500` / `invert`, `change -0.0004` → `0.0% 전주 대비`, `text-neutral-500`. 기존 케이스는 그대로 통과해야 한다.

### 2. `formatPercent`가 `-0.0%`를 내지 않게 한다 (`src/lib/format.ts`)

`formatPercent(-0.0003)`이 `'-0.0%'`가 된다(Intl이 0으로 반올림된 음수에 부호를 남긴다).

- 표시값이 0으로 반올림되면 `'0.0%'`를 돌려준다. 그 밖의 음수는 지금처럼 ASCII 하이픈이다(`-0.05 → '-5.0%'`).
- 테스트: `-0.0003 → '0.0%'`, `-0.0004 → '0.0%'`, `-0.0006 → '-0.1%'`. 기존 케이스(`0.3104 → '31.0%'`, `0 → '0.0%'`, `-0.05 → '-5.0%'`)는 그대로 통과해야 한다.

### 3. 목록 key 충돌 (`src/app/page.tsx`, `src/components/WarningBox.tsx`)

3줄 요약은 `key={line}`, 경고는 `key={warning}`이라 같은 문구가 두 번 나오면 key가 겹친다.

- 두 목록은 순서가 바뀌지 않는 정적 목록이므로 인덱스를 key에 넣는다(예: `` `${index}:${line}` ``).
- 테스트 (`WarningBox.test.tsx`): 같은 문구 두 개를 넘기면 `li`가 두 개 렌더링되고 React key 경고(`console.error`)가 없다.

### 4. Context 값 메모 (`src/components/DataProvider.tsx`)

`value` 객체를 렌더링마다 새로 만들어 모든 `useData` 사용처가 다시 렌더링된다.

- `value`를 `useMemo`로 감싼다(의존성: `dataset`, `settings`, `model`).
- 테스트: 같은 Provider 안에서 자식이 다시 렌더링돼도(예: 부모 상태 변경으로 Provider가 다시 렌더링) `dataset`·`model` 참조가 바뀌지 않으면 `useData()`가 같은 객체를 돌려준다. 기존 테스트는 그대로 통과해야 한다.

### 5. falsy 값 렌더링 (`Card.tsx`, `EmptyState.tsx`, `PageHeader.tsx`)

`{actions && …}`, `{children && …}`는 `0`을 넘기면 화면에 `0`이 찍힌다.

- `ReactNode` prop(`actions`, `children`)은 `!= null && !== false`처럼 값이 있는지로 확인한다. `PageHeader`의 `subtitle`(문자열)은 빈 문자열이면 그리지 않는 지금 동작을 유지한다.
- 테스트: `Card`에 `actions={0}`을 넘기면 `0`이 보인다(값으로서 렌더링), `actions` 없음·`null`·`false`면 actions 영역이 없다. 의도는 "값이 있으면 그대로 그리고, 없으면 영역을 만들지 않는다"이다.

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·추가 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (새 파일 없음)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (계산은 lib, 컴포넌트는 그리기만, 사용자 값은 텍스트로만)
3. 결과에 따라 `phases/2-overview/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 반응형(모바일) 레이아웃을 넣지 마라. 이유: 모바일 화면은 6순위다(PRD).
- `ActionList` 배지에 툴팁을 넣지 마라. 이유: 근거(`detail`)가 배지 옆에 이미 글로 보이고, 툴팁 컴포넌트는 다음 phase(3-sku-inventory)에서 만든다.
- `src/lib/metrics/**`의 계산을 바꾸지 마라. `src/lib/format.ts`는 2번만 고친다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라.
- 패키지를 설치하거나 `package.json`, `package-lock.json`을 바꾸지 마라.
- `docs/`, `src/types/index.ts`, `.gitignore`, `scripts/`, `.claude/`, `.codex/`, `.github/`, `AGENTS.md`, `CLAUDE.md`를 고치지 마라. 이유: 이 step의 범위가 아니다.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지). 이유: 이 브랜치는 이미 push되어 있다.
