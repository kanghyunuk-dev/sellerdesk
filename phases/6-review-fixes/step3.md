# Step 3: ui-fixes

화면 쪽 리뷰 지적 4건을 고친다. 문서(`docs/ARCHITECTURE.md` lib/metrics 경계, `docs/DESIGN.md` 용어 툴팁, `docs/BROWSER_TESTING.md` S2-7·S3-4·S9-7)는 이 브랜치에서 이미 고쳤다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/ARCHITECTURE.md`의 "모듈 경계" lib/metrics(근거 행 id)
- `/docs/DESIGN.md`의 "용어 툴팁"
- `/docs/UX_GUIDE.md`의 원칙 2(막다른 길을 만들지 않는다)
- `/docs/BROWSER_TESTING.md`의 S2, S3-4, S9-7
- `/src/app/page.tsx`, `/src/app/page.test.tsx`
- `/src/components/rowAnchor.ts`, `/src/components/rowAnchor.test.ts`, 이를 쓰는 `SkuTable.tsx`, `ReorderTable.tsx`, `OverdueTable.tsx`
- `/src/lib/metrics/dashboard.ts`(`buildActions`의 `href`), `/src/lib/report/decisions.ts`(`href`)
- `/src/components/TermTooltip.tsx`, `/src/components/TermTooltip.test.tsx`
- `/src/components/useHashTarget.ts`, `/src/components/useHashTarget.test.tsx`

## 작업

테스트를 먼저 쓰고, 실패를 확인한 뒤 구현을 고친다.

### 1. 완성된 주가 없어도 개요에 확인 필요를 보인다 (`src/app/page.tsx`)

지금은 `report === null`이면 EmptyState만 그리고 확인 필요 카드도 숨긴다. 그런데 `actions`(품절·품절 위험·쿠팡 미납)는 리포트와 관계없이 계산되고, 사이드바에는 개수가 그대로 보인다.

- `report === null`이면 KPI 카드 줄과 3줄 요약 자리에 지금의 EmptyState를 두고, 그 아래에 `<Card title="확인 필요" count={actions.length}><ActionList items={actions} /></Card>`를 전체 폭으로 그린다.
- `report`가 있을 때의 화면은 바꾸지 않는다.
- 테스트(`page.test.tsx`): `report: null`이고 `actions`가 있는 모델 → "완성된 주가 없습니다"와 함께 "확인 필요" 카드, 개수, 각 항목의 근거 링크가 보인다. 기존 "리포트가 없으면 빈 상태와 데이터 경고를 표시한다" 테스트는 그대로 통과해야 한다.

### 2. 근거 행 id를 lib 한 곳에서 만든다

지금 행 id 형식은 `src/components/rowAnchor.ts`에 있고, lib의 `href`(`dashboard.ts`, `decisions.ts`)는 같은 형식을 따로 문자열로 만든다.

- 새 파일 `src/lib/metrics/anchor.ts`: `skuRowId(sku: string): string`(`sku-` + `encodeURIComponent(sku)`), `poRowId(poId: string): string`(`po-` + `encodeURIComponent(poId)`). 테스트 `anchor.test.ts`를 먼저 쓴다.
- `dashboard.ts`, `decisions.ts`의 `href`는 이 함수로 만든다(예: `` `/inventory#${skuRowId(row.sku)}` ``). 만들어지는 문자열은 지금과 같아야 한다.
- `SkuTable`, `ReorderTable`, `OverdueTable`은 id 함수를 `@/lib/metrics/anchor`에서 가져온다. `src/components/rowAnchor.ts`에는 강조 클래스(`HIGHLIGHT_ROW_CLASS`, `HIGHLIGHT_CELL_CLASS`)만 남긴다.
- `rowAnchor.test.ts`의 id 테스트는 `anchor.test.ts`로 옮긴다(같은 기대값). 클래스 테스트는 그대로 둔다.

### 3. 용어 툴팁 접근성 (`src/components/TermTooltip.tsx`)

- 트리거의 `aria-describedby`가 닫혀 있을 때도 설명 텍스트를 가진 요소를 가리킨다(예: `hidden` 속성을 단 span). 포커스를 받는 순간 스크린 리더가 설명을 읽을 수 있어야 한다.
- 보이는 팝업(`role="tooltip"`)은 지금처럼 열릴 때만 DOM에 있다. 기존 테스트의 `queryByRole('tooltip')` 기대값을 지킨다.
- 마우스를 트리거에서 툴팁 위로 옮기는 동안에는 닫히지 않는다. 트리거와 툴팁을 모두 벗어나면 닫힌다(짧은 지연은 150ms 이하). Esc로 닫는 동작과 포커스로 여는 동작은 그대로다.
- 테스트(`TermTooltip.test.tsx`):
  - 열기 전에도 트리거가 `toHaveAccessibleDescription(<설명>)`이다.
  - 트리거에서 `mouseLeave` 후 바로 툴팁에 `mouseEnter`하면 열린 상태가 유지되고, 툴팁에서도 벗어나면 닫힌다.
  - 지연을 넣었다면 기존 "벗어나면 숨긴다" 테스트는 타이머를 진행하거나 `waitFor`로 기다리게 바꿔도 된다. "숨긴다"는 기대는 그대로다.

### 4. 해시가 사라지면 강조를 지운다 (`src/components/useHashTarget.ts`)

`/inventory#sku-X`에서 사이드바 "재고·발주"(`/inventory`)를 누르면 Next `<Link>`가 `history.pushState`로 주소만 바꾼다. 그래서 `hashchange`·`popstate`가 오지 않고 강조가 남는다(브라우저에서 확인함).

- 지금 구독(`hashchange`, `popstate`)에 더해, 브라우저에 Navigation API(`window.navigation`)가 있으면 그 `currententrychange` 이벤트에도 구독해 해시를 다시 읽는다. 없으면 지금 동작 그대로다. TypeScript 타입에 `navigation`이 없으면 좁은 타입 가드로 다룬다(`any` 금지).
- 시그니처 `useHashTarget(deps?: unknown): string | null`과 스크롤 동작은 그대로다.
- 테스트(`useHashTarget.test.tsx`): `window.navigation`을 `EventTarget`으로 흉내 낸 뒤 `history.pushState`로 해시를 없애고 `currententrychange`를 보내면 훅이 `null`을 돌려준다. 테스트가 끝나면 흉내 낸 `navigation`을 지운다.

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·추가 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (새 파일은 `src/lib/metrics/anchor.ts`와 그 테스트뿐, 새 폴더 없음)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib`에서 react·next import 없음, 사용자 값은 텍스트로만, `dangerouslySetInnerHTML` 없음)
3. 결과에 따라 `phases/6-review-fixes/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `npm run dev`(`next dev`)를 실행하지 마라. 이유: 같은 폴더에서 이미 개발 서버가 돌고 있다.
- `href` 문자열 형식, 행 강조 색, 툴팁 모양(DESIGN.md 클래스)과 문구를 바꾸지 마라. 이유: 이번 수정은 위치·접근성·해제 동작뿐이다.
- 경고 문장, 계산, 엑셀을 고치지 마라. 이유: 앞 step에서 했다.
- `history.pushState`를 덮어쓰거나 감싸지 마라. 이유: Next 라우터가 같은 함수를 쓴다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 고쳤고 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라. 옮길 수 있는 것은 `rowAnchor.test.ts`의 id 테스트뿐이고, 바꿀 수 있는 것은 툴팁 지연에 맞춘 기다리기뿐이다.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지). 이유: 이 브랜치는 push된다.
