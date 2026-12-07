# Step 0: table-parts

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/AGENTS.md`
- `/docs/DESIGN.md` (**용어 툴팁**과 용어 표, **표**, 근거로 이동, 애니메이션)
- `/docs/PRD.md` (근거 행 링크 규칙 `/sku#sku-<id>`, `/inventory#sku-<id>`, `/inventory#po-<id>`, F2)
- `/docs/ARCHITECTURE.md` (폴더 목록: `hooks/` 폴더 금지)
- `/src/components/Badge.tsx`, `/src/components/Card.tsx` (이전 phase에서 만든 공용 컴포넌트)
- `/src/lib/metrics/dashboard.ts` (`href`를 만드는 방식: `encodeURIComponent`)

이전 phase에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

다음 두 step(`/sku`, `/inventory` 화면)이 쓸 표 부품을 만든다. 각 파일의 테스트를 먼저 쓴다(jsdom).

### `src/components/TermTooltip.tsx` (`'use client'`)

```ts
export const TERM_TIPS: Record<TermKey, string>; // DESIGN.md 용어 표의 설명 그대로
export function TermTooltip(props: { tip: string; children: React.ReactNode; underline?: boolean }): JSX.Element;
```

- `TermKey`는 `'profit' | 'margin' | 'acos' | 'break_even_acos' | 'coupang_revenue' | 'stock' | 'daily_demand' | 'days_of_cover' | 'threshold_days' | 'suggested_qty'`. 설명 문장은 DESIGN.md 용어 표와 한 글자도 다르지 않게 옮긴다.
- 대상 요소: `tabIndex={0}`, `underline`(기본 `true`)이면 `underline decoration-dotted underline-offset-2`.
- 마우스를 올리거나(`mouseenter`) 키보드로 포커스하면(`focus`) 보이고, `mouseleave`·`blur`·`Escape`로 숨긴다.
- 툴팁은 `react-dom`의 `createPortal`로 `document.body`에 `position: fixed`로 띄운다. 위치는 대상의 `getBoundingClientRect()` 아래쪽. 이유: 표를 감싼 `overflow-x-auto`에 잘리지 않아야 한다.
- 툴팁 요소: `role="tooltip"`, 대상의 `aria-describedby`와 연결, 스타일 `max-w-[280px] rounded-md bg-neutral-900 px-2.5 py-1.5 text-xs text-white`. 내용은 텍스트로만 넣는다.

### `src/components/rowAnchor.ts` (+ `rowAnchor.test.ts`)

```ts
export function skuRowId(sku: string): string; // 'sku-' + encodeURIComponent(sku)
export function poRowId(poId: string): string;  // 'po-' + encodeURIComponent(poId)
```

`lib/metrics/dashboard.ts`가 만드는 `href`의 `#` 뒤와 같은 값이어야 한다.

### `src/components/useHashTarget.ts` (`'use client'`, + `useHashTarget.test.tsx`)

```ts
export function useHashTarget(): string | null;
```

- 마운트할 때와 `hashchange` 이벤트 때 `window.location.hash`에서 `#`를 뗀 값을 돌려준다(없으면 `null`). 디코딩하지 않는다. 행 id도 인코딩된 값이다.
- 값이 생기면 `document.getElementById(id)`로 요소를 찾아 `scrollIntoView({ block: 'center' })`를 부른다. `querySelector`는 쓰지 않는다(id에 `%`가 들어갈 수 있다). jsdom에는 `scrollIntoView`가 없으니 테스트에서 mock한다.
- 데이터가 늦게 준비되어 행이 나중에 생길 수 있으므로, 인자로 받은 의존 값(예: `ready`)이 바뀔 때 다시 스크롤할 수 있게 `useHashTarget(deps?: unknown)` 형태로 만들어도 된다.

### 표 행 강조 규칙 (다음 step에서 쓴다)

강조 행은 `bg-blue-50`이고 첫 칸 왼쪽에 3px 파란 선(`shadow-[inset_3px_0_0_#1d4ed8]`)이다. 이 클래스 문자열을 `rowAnchor.ts`에서 `HIGHLIGHT_ROW_CLASS`, `HIGHLIGHT_CELL_CLASS` 상수로 내보낸다.

### 테스트 (반드시 포함)

- TermTooltip: 처음에는 툴팁이 없음 → `mouseenter` 후 `role="tooltip"`에 설명 문구 → `mouseleave` 후 사라짐. 포커스(`user.tab()`)로도 보임, `Escape`로 숨김. `TERM_TIPS.acos`가 `광고비 ÷ 광고 매출`.
- rowAnchor: `skuRowId('A/1') = 'sku-A%2F1'`, `poRowId('PO 7') = 'po-PO%207'`
- useHashTarget: `location.hash = '#sku-A%2F1'`이면 `'sku-A%2F1'`을 돌려주고 해당 id 요소의 `scrollIntoView`가 불림, 해시가 없으면 `null`, `hashchange` 후 새 값

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 새 테스트 포함 전체 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (모두 `src/components/` 안)
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가?
   - DESIGN.md 애니메이션 규칙(색 전환 외 금지)을 지키는가?
3. 결과에 따라 `phases/3-sku-inventory/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"` (내보낸 이름 포함)
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 툴팁 라이브러리(floating-ui, radix 등)를 설치하지 마라. 이유: ADR 의존성 목록 밖이다.
- 브라우저 기본 `title` 속성만으로 툴팁을 대신하지 마라. 이유: 키보드 포커스로 보이지 않는다 (DESIGN.md). 긴 상품명의 `title`은 예외다.
- `src/hooks/` 폴더를 만들지 마라. 이유: ARCHITECTURE.md 목록에 없는 폴더다.
- 페이지(`src/app/**/page.tsx`)를 만들거나 고치지 마라. 이유: 다음 step에서 만든다.
- 기존 테스트를 깨뜨리지 마라
