# Step 5: review-fixes

PR 리뷰에서 나온 문제 4건을 고친다. 문서(`docs/DATA_SPEC.md` 재고 상태, `docs/ARCHITECTURE.md`의 `ReorderRow.status`, `docs/DESIGN.md` 배지·툴팁, `docs/PRD.md` 상태별 화면)는 이 브랜치에서 이미 고쳤다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "재고 상태" 행과 아래 경계값 표의 "리드타임 없음" 행
- `/docs/ARCHITECTURE.md`의 `ReorderRow`
- `/docs/DESIGN.md`의 "배지"와 "용어 툴팁"
- `/src/types/index.ts`의 `ReorderStatus`, `ReorderRow`
- `/src/lib/metrics/reorder.ts`(`REORDER_PRIORITY`, `getReorderStatus`, `compareReorderRows`), `/src/lib/metrics/reorder.test.ts`
- `/src/components/ReorderTable.tsx`, `/src/components/ReorderTable.test.tsx`, `/src/components/Badge.tsx`
- `/src/components/TermTooltip.tsx`, `/src/components/TermTooltip.test.tsx`
- `/src/components/useHashTarget.ts`, `/src/components/useHashTarget.test.tsx`
- `/eslint.config.mjs`, `/src/lib/boundary.test.ts`

## 작업

테스트를 먼저 쓰고, 실패를 확인한 뒤 구현을 고친다.

### 1. 리드타임이 빈 SKU의 재고 상태 "리드타임 없음"

지금은 리드타임이 비면 기준 일수가 `null`이라 품절 위험을 판정하지 못하는데도 `ok`가 되어 표에 초록 "정상" 배지가 나온다.

- `ReorderStatus`에 `'no_lead_time'`을 더한다: `'stockout' | 'risk' | 'no_lead_time' | 'ok' | 'no_demand'`.
- `getReorderStatus` 판정 순서: 수요 0(`days_of_cover === null`) → `no_demand`, 재고 0 → `stockout`, 기준 일수가 `null` → `no_lead_time`, 소진 예상일 < 기준 일수 → `risk`, 그 밖 `ok`.
- 표 순서(`REORDER_PRIORITY`): stockout, risk, no_lead_time, ok, no_demand. `no_lead_time` 안에서는 SKU 문자열 순이다(`ok`와 같다).
- `ReorderTable`: `no_lead_time`은 `<Badge tone="neutral">리드타임 없음</Badge>`이고, 다른 상태 배지처럼 `TermTooltip`(`underline={false}`)으로 근거를 붙인다. 문구: `상품 마스터에 리드타임(lead_time_days)이 없어 품절 위험을 판정하지 못했습니다. 리드타임을 채우면 계산합니다.`
- 확인 필요(`actions`), 결정할 일, 3줄 요약 ②는 지금처럼 stockout·risk만 쓴다. `no_lead_time`을 그쪽에 넣지 않는다.
- 테스트:
  - `reorder.test.ts`: 상품 마스터에 있고 리드타임이 빈 SKU가 재고 > 0·수요 > 0이면 `no_lead_time`, 재고 0이면 `stockout`, 수요 0이면 `no_demand`. 상품 마스터에 없는 SKU(수요 > 0, 재고 > 0)도 `no_lead_time`이다. 다섯 상태가 섞인 표 순서 테스트.
  - `ReorderTable.test.tsx`: "리드타임 없음" 배지가 회색(`bg-neutral-100 text-neutral-500`)이고, 포커스하면 위 툴팁 문구가 보인다.
  - 기존 테스트 중 리드타임이 빈 행의 기대 상태 `ok`는 `no_lead_time`으로 바꿔도 된다. 그 밖의 기대값은 바꾸지 않는다.

### 2. 툴팁: 마우스와 포커스를 따로 본다 (`TermTooltip.tsx`)

지금은 키보드 포커스로 연 툴팁이 마우스가 트리거를 지나가기만 해도 닫히고, 마우스가 툴팁 위에 있는데 포커스가 빠져도 닫힌다.

- 마우스가 트리거나 툴팁 위에 있는지와, 트리거에 포커스가 있는지를 따로 기억한다. 둘 중 하나라도 참이면 열려 있고, 둘 다 거짓이 되면 닫는다(마우스가 벗어날 때의 짧은 지연은 그대로).
- Esc는 지금처럼 바로 닫는다.
- 테스트: 포커스로 연 뒤 트리거에서 `mouseEnter`→`mouseLeave`하고 지연이 지나도 열려 있다. 마우스로 툴팁 위에 있는 동안 `blur`가 와도 열려 있다. 둘 다 끝나면 닫힌다.

### 3. 해시 변경 알림을 React 커밋 밖으로 미룬다 (`useHashTarget.ts`)

브라우저에서 `/sku#sku-AR-PST48`에서 사이드바 "SKU 성과"를 누르면, 강조는 지워지지만 콘솔에 `useInsertionEffect must not schedule updates.`가 나온다. Next 라우터가 `useInsertionEffect` 안에서 `history.pushState`를 부르면 `currententrychange`가 동기로 오고, 그 자리에서 `useSyncExternalStore`의 `onChange`를 부르기 때문이다.

- `currententrychange` 리스너는 `onChange`를 바로 부르지 말고 `queueMicrotask`로 미뤄 부른다. 구독을 해제한 뒤에는 미뤄 둔 호출이 `onChange`를 부르지 않게 한다.
- `hashchange`·`popstate`는 지금처럼 바로 부른다.
- 테스트: `currententrychange`를 보낸 직후(같은 동기 흐름)에는 `onChange`가 불리지 않고, 마이크로태스크가 지난 뒤 훅이 새 해시(없으면 `null`)를 돌려준다. 해제 뒤에는 불리지 않는다. 기존 `currententrychange` 테스트는 `await act(async () => …)` 등으로 기다리게 바꿔도 된다(기대값은 그대로).

### 4. lib의 `require()` 막기 (`eslint.config.mjs`)

lib 규칙이 `.cjs`·`.js`도 검사하지만 `require('react')`, `require('../components/Card')`는 통과한다.

- lib 규칙의 `no-restricted-syntax`에 `require(...)` 호출을 금지하는 선택자를 더한다(lib는 ESM만 쓴다). 메시지는 한국어 한 줄.
- 테스트(`boundary.test.ts`): `src/lib/__boundary__.cjs`에서 `const React = require('react');` → `no-restricted-syntax` error, `src/lib/__boundary__.ts`에서 `require('../components/Card')` → error.

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·추가 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md의 `ReorderRow.status`(`'stockout'|'risk'|'no_lead_time'|'ok'|'no_demand'`)와 같은가?
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib`에서 react·next import 없음, 계산은 lib에서만)
3. 결과에 따라 `phases/6-review-fixes/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `npm run dev`(`next dev`)를 실행하지 마라. 이유: 같은 폴더에서 이미 개발 서버가 돌고 있다.
- 경고 문장, 확인 필요·결정할 일의 대상(stockout·risk), 추천 수량 계산을 바꾸지 마라. 이유: 이번 수정은 표의 상태 표시뿐이다.
- `history.pushState`를 덮어쓰거나 감싸지 마라. 이유: Next 라우터가 같은 함수를 쓴다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 고쳤고 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라. 바꿀 수 있는 것은 위 1·3에 적은 것뿐이다.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지). 이유: 이 브랜치는 이미 push되어 있다.
