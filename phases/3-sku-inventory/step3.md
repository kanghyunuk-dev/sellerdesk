# Step 3: review-fixes

PR 리뷰에서 나온 사소한 문제를 고친다. 표의 행 id와 강조, 해시 감지, 툴팁 위치, 표시 색과 문구, 메뉴 활성, 화면 부제만 다룬다. 계산과 링크 형식(`docs/PRD.md`의 `/inventory#po-<id>`)은 바꾸지 않는다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 현재 코드와 테스트를 파악하라:

- `/docs/PRD.md` (근거 행 링크 규칙), `/docs/DESIGN.md` (용어 툴팁, 상태 배지 근거 툴팁), `/docs/DATA_SPEC.md` (확인 필요 근거 문구)
- `/src/components/OverdueTable.tsx`, `/src/components/OverdueTable.test.tsx`
- `/src/components/useHashTarget.ts`, `/src/components/useHashTarget.test.tsx`
- `/src/components/TermTooltip.tsx`, `/src/components/TermTooltip.test.tsx`
- `/src/components/SkuTable.tsx`, `/src/components/SkuTable.test.tsx`
- `/src/components/Sidebar.tsx`, `/src/components/Sidebar.test.tsx`
- `/src/components/PageHeader.tsx`, `/src/components/PageHeader.test.tsx`

## 작업

각 항목은 테스트를 먼저 고치거나 더한 뒤 구현을 고친다.

### 1. 쿠팡 미납 표의 중복 id (`src/components/OverdueTable.tsx`)

쿠팡 PO 하나에 SKU가 여러 개면 미납 행이 PO·SKU별로 여러 개 나오는데, 행 id를 `poRowId(po_id)`로만 만들어 같은 id가 여러 행에 붙는다(HTML에서 id는 하나여야 한다).

- 링크 형식(`/inventory#po-<po_id>`)과 `poRowId`는 그대로 둔다.
- 같은 `po_id`의 행 중 **첫 행에만** `id`를 붙인다. 강조(`HIGHLIGHT_ROW_CLASS`, 첫 칸 `HIGHLIGHT_CELL_CLASS`)는 해시가 가리키는 PO의 **모든 행**에 그대로 한다.
- 테스트: 같은 PO의 SKU 두 행 → `id="po-PO-1"`인 요소가 하나, `highlightId='po-PO-1'`이면 두 행 모두 강조.

### 2. 해시 감지 (`src/components/useHashTarget.ts`)

지금은 `hashchange`만 구독한다. 브라우저 뒤로·앞으로 이동(`popstate`)으로 해시만 바뀌는 경우도 다시 읽는다.

- `subscribe`에서 `hashchange`와 `popstate`를 모두 구독·해제한다.
- 테스트: `history.pushState`로 해시를 바꾼 뒤 `popstate` 이벤트를 보내면 훅이 새 id를 돌려준다. 기존 `hashchange` 테스트는 그대로 통과해야 한다.

### 3. 툴팁이 스크롤 때 제자리에 남는 문제 (`src/components/TermTooltip.tsx`)

툴팁은 열릴 때의 화면 좌표(`fixed`)로 고정되어, 열린 채로 페이지나 표를 스크롤하면 라벨에서 떨어진다.

- 툴팁이 열려 있는 동안 `scroll`(캡처 단계, 표의 가로 스크롤 포함)과 `resize`가 일어나면 툴팁을 닫는다. 닫힐 때 리스너를 해제한다.
- 테스트: 툴팁을 연 뒤 `window`에 `scroll` 이벤트를 보내면 `role="tooltip"`이 사라진다. 기존 테스트(마우스·포커스로 열기, `Escape`로 닫기)는 그대로 통과해야 한다.

### 4. SKU 표의 표시 (`src/components/SkuTable.tsx`)

- ACoS 칸: 광고 손실이어도 ACoS가 `null`(광고 매출 0)이면 빨간색이 아니라 `—`의 회색으로 둔다. 빨간색은 `ad_status === 'loss'`이고 `acos !== null`일 때만.
- 광고 손실 배지 툴팁 문구: ACoS가 `null`이면 확인 필요 근거(DATA_SPEC)와 같은 말로 `광고 매출 없이 광고비 지출 — 광고비 ${formatKrw(ad_spend_krw)}`. ACoS가 있으면 지금 문구(DESIGN.md 예시 `ACoS 52.0% > 손익분기 ACoS 40.9% — 광고비가 광고로 번 이익보다 큽니다`) 그대로.
- 테스트: 광고비 > 0, 광고 매출 0인 행 → ACoS 칸 `—`에 `text-red-600`이 없고, 배지 툴팁이 위 문구.

### 5. 메뉴 활성 판정 (`src/components/Sidebar.tsx`)

`pathname.startsWith(href)`라 `/sku-report` 같은 경로에서도 `SKU 성과`가 활성이 된다.

- `/`는 지금처럼 정확히 같을 때만. 그 밖에는 `pathname === href || pathname.startsWith(href + '/')`.
- 테스트: `/sku`·`/sku/x`에서 `SKU 성과` 활성, `/sku-report`에서 비활성.

### 6. 리포트가 없을 때 화면 부제 (`src/components/PageHeader.tsx`의 `periodSubtitle`)

기준일은 있는데 완성된 주의 리포트가 없으면(`report === null`) 지금 부제 끝이 `전주 데이터 없음`이라, 전주만 빠진 것처럼 읽힌다.

- `report === null`이면 비교 부분을 빼고 `기준일 … · 직전 완성 주 … ~ …`까지만 돌려준다. `report`가 있고 `previous`가 `null`이면 지금처럼 `전주 데이터 없음`. 기준일이 없으면 지금처럼 `null`.
- 테스트: 위 세 경우. 기존 `전주 11/16~11/22와 비교` 테스트는 그대로 통과해야 한다.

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
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (계산은 lib, 사용자 값은 텍스트로만)
3. 결과에 따라 `phases/3-sku-inventory/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 링크 형식(`/sku#sku-<id>`, `/inventory#sku-<id>`, `/inventory#po-<id>`)과 `src/lib/metrics/dashboard.ts`의 `href`를 바꾸지 마라. 이유: `docs/PRD.md`에 정한 규칙이다.
- `src/lib/**`의 계산을 바꾸지 마라.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라. 바꿀 수 있는 기대값은 4번(ACoS `null` 툴팁 문구)과 6번(리포트 없음 부제)뿐이다.
- 패키지를 설치하거나 `package.json`, `package-lock.json`을 바꾸지 마라.
- `docs/`, `src/types/index.ts`, `.gitignore`, `scripts/`, `.claude/`, `.codex/`, `.github/`, `AGENTS.md`, `CLAUDE.md`를 고치지 마라. 이유: 이 step의 범위가 아니다.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지). 이유: 이 브랜치는 이미 push되어 있다.
