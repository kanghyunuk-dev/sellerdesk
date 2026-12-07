# Step 1: app-shell

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/AGENTS.md`
- `/docs/PRD.md` (**화면**의 공통 줄, 상태별 화면의 예상 못 한 오류)
- `/docs/DESIGN.md` (색상의 배경·활성 메뉴·샘플 배너, 배지의 메뉴 개수, **레이아웃**, 애니메이션)
- `/docs/ARCHITECTURE.md` (페이지는 `'use client'`, `layout.tsx`만 서버 컴포넌트로 `DataProvider`를 감싼다)
- `/src/components/DataProvider.tsx` (`useData`)
- `/src/lib/format.ts` (`formatKrw` 등)
- `/src/app/layout.tsx`, `/src/app/page.tsx`

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

컴포넌트마다 테스트(`<이름>.test.tsx`, 맨 위 `// @vitest-environment jsdom`)를 먼저 쓴다. 테스트에서는 `vi.mock('@/components/DataProvider')`로 `useData`가 돌려줄 값을 정하고, `next/navigation`의 `usePathname`도 mock한다.

### `src/components/Sidebar.tsx` (`'use client'`)

- 폭 `w-56`, `bg-white border-r border-neutral-200`. 맨 위 제품명 `SellerDesk`와 그 아래 보조 색 `셀러 운영 대시보드`.
- 메뉴는 파일 안의 배열 상수로 둔다. **이번 phase는 `{ href: '/', label: '개요' }` 하나만** 넣는다. 다른 화면의 메뉴는 그 화면을 만드는 phase에서 이 배열에 더한다(없는 화면으로 가는 링크를 만들지 않기 위해).
- 링크는 `next/link`. 현재 경로와 같으면 활성: `bg-blue-50 text-blue-700 font-semibold` (`/`는 정확히 같을 때만, 나머지는 경로가 그 값으로 시작할 때).
- '개요' 옆에 확인 필요 개수 `model.actions.length`(0보다 클 때만): `rounded bg-red-50 px-1.5 text-xs font-semibold text-red-700`.
- 맨 아래(`border-t`, `text-xs text-neutral-500`) 세 줄: 데이터 상태(`mode`가 `sample`이면 `샘플 데이터`, `user`면 `내 데이터`), `기준일 ${model.base_date ?? '—'}`, `환율 $1 = ${formatKrw(settings.fx_krw_per_usd)}`.
- `ready`가 `false`이거나 `model`이 `null`이면 개수 배지는 없고 기준일은 `—`.

### `src/components/SampleBanner.tsx` (`'use client'`)

- `mode === 'sample'`일 때만 보인다. `bg-orange-50 border-b border-orange-200`, 문구 `샘플 데이터입니다. 가상 브랜드 상품 12개의 90일치로 계산한 화면입니다.`
- "내 데이터 올리기 →" 링크는 4순위 phase에서 더한다. 지금은 넣지 않는다.

### `src/components/AppShell.tsx` (`'use client'`)

- 데스크톱 레이아웃: 왼쪽 `Sidebar`, 오른쪽 열 맨 위에 `SampleBanner`, 그 아래 `<main className="mx-auto max-w-6xl px-6 py-6">{children}</main>`. 페이지 배경은 `bg-neutral-50`.
- 모바일 레이아웃(768px 미만 상단 메뉴)은 6순위 phase에서 만든다.

### `src/app/layout.tsx` 수정

- `<body>` 안을 `<DataProvider><AppShell>{children}</AppShell></DataProvider>`로 감싼다. `layout.tsx`는 서버 컴포넌트로 둔다(`'use client'`를 붙이지 않는다). 기존 Pretendard 링크와 metadata는 그대로 둔다.

### `src/app/error.tsx` (`'use client'`)

- Next.js 오류 경계. 카드 안에 `예상하지 못한 오류가 발생했습니다.`와 [다시 시도] 버튼(Secondary 스타일, `reset()` 호출).
- [저장 데이터 지우기]는 저장 기능이 생기는 4순위 phase에서 더한다.

### 테스트 (반드시 포함)

- Sidebar: 메뉴 '개요'가 `/`에서 활성 클래스, 개수 배지에 `3`, 샘플 모드 문구 `샘플 데이터`, 기준일 `2026-11-29`, 환율 `$1 = 1,400원`, 준비 전에는 배지 없음
- SampleBanner: 샘플 모드에서 문구가 보이고, `user` 모드에서는 안 보임
- AppShell: children이 렌더링됨

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 새 컴포넌트 테스트 포함 전체 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가?
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (계산하지 않고 `model`을 그리기만 한다)
   - DESIGN.md 안티패턴(blur, 그라데이션, 보라색, 이모지, 애니메이션)이 없는가?
3. 결과에 따라 `phases/2-overview/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"` (메뉴 배열 상수 이름 포함)
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 아직 없는 화면(`/sku`, `/inventory`, `/report`, `/data`)으로 가는 링크를 만들지 마라. 이유: 첫 배포 전까지 404가 난다. 메뉴는 화면을 만드는 phase에서 더한다.
- 아이콘 라이브러리를 설치하거나 이모지를 쓰지 마라. 이유: ADR 의존성 목록 밖이고 DESIGN.md가 금지한다.
- `transition-colors` 외의 애니메이션을 쓰지 마라. 이유: DESIGN.md.
- `page.tsx`를 고치지 마라. 이유: 개요 화면은 다음 step에서 만든다.
- 기존 테스트를 깨뜨리지 마라
