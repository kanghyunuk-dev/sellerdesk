# Step 5: data-links

다른 화면에서 데이터 화면으로, 개요에서 주간 리포트로 가는 다음 단계 링크를 단다(UX_GUIDE "화면별 들어오는 길과 다음 단계"). 막다른 길을 없애는 step이다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/PRD.md`의 "화면"(공통: 샘플 배너) 절
- `/docs/UX_GUIDE.md`의 "단계 전환 규칙" 2, "화면별 들어오는 길과 다음 단계", "문구"(용어: 다음 단계 링크) 절
- `/docs/DESIGN.md`의 "버튼"(Text), "경고와 빈 상태" 절
- `/docs/BROWSER_TESTING.md`의 S1-2·6, S4-1, S5-1, S7-1, S9-3·4
- `/src/components/SampleBanner.tsx`와 테스트
- `/src/components/EmptyState.tsx`와 테스트
- `/src/app/page.tsx`, `/src/app/sku/page.tsx`, `/src/app/report/page.tsx`, `/src/app/inventory/page.tsx`와 각 테스트
- `/src/components/PageHeader.tsx` (`actions` 자리)

## 작업

테스트를 먼저 고치거나 더한 뒤 구현한다. 링크는 모두 `next/link`이고 Text 버튼 모양(`text-sm text-blue-700 hover:underline`)이다.

### 1. 샘플 배너 (`src/components/SampleBanner.tsx`)

- 문장 뒤에 `내 데이터 올리기 →`(`/data`)를 붙인다.
- 경로가 `/data`(또는 `/data/`로 시작)이면 배너 전체를 그리지 않는다(`usePathname`). 이유: 이미 데이터 화면에 있다(PRD).

### 2. 빈 상태 "데이터 화면으로 →"

- `/`, `/sku`, `/report`의 `완성된 주가 없습니다` `EmptyState`에 `children`으로 `데이터 화면으로 →`(`/data`)를 넣는다. `EmptyState` 컴포넌트 자체는 바꾸지 않는다(이미 `children`을 받는다).

### 3. 재고·발주의 설정 안내 (`src/app/inventory/page.tsx`)

- `안전재고 14일 · 목표 보유일 60일 기준입니다. 설정은 데이터 화면에서 바꿉니다.`에서 `데이터 화면`만 `/data` 링크로 바꾼다. 문장 글자는 그대로다.

### 4. 개요 "주간 리포트 →" (`src/app/page.tsx`)

- `PageHeader`의 `actions`에 `주간 리포트 →`(`/report`)를 넣는다. 개요에는 Primary 버튼을 두지 않는다(UX_GUIDE 단계 전환 규칙 1).
- 완성된 주가 없어도 링크는 둔다(리포트 화면이 빈 상태와 데이터 화면 링크를 보여 준다).

### 5. 테스트

- `SampleBanner.test.tsx`: 샘플 모드에서 `내 데이터 올리기 →`의 `href`가 `/data`. `usePathname`을 mock해 `/data`이면 배너가 없다. 내 데이터 모드면 없다(기존)
- `src/app/page.test.tsx`: `주간 리포트 →`의 `href`가 `/report`. 완성된 주가 없을 때 `데이터 화면으로 →`의 `href`가 `/data`
- `src/app/sku/page.test.tsx`, `src/app/report/page.test.tsx`: 완성된 주가 없을 때 `데이터 화면으로 →`
- `src/app/inventory/page.test.tsx`: 안내 문장이 그대로이고 `데이터 화면` 링크의 `href`가 `/data`

`usePathname`을 쓰는 컴포넌트 테스트는 `vi.mock('next/navigation', …)`으로 경로를 정한다(`Sidebar.test.tsx` 참고).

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
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가?
3. 결과에 따라 `phases/9-data-screen/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 링크 문구를 바꾸지 마라(`내 데이터 올리기 →`, `데이터 화면으로 →`, `주간 리포트 →`). 이유: UX_GUIDE 용어 표의 고정 문구이고 브라우저 확인 시나리오가 이 글자로 찾는다.
- 링크를 Primary 버튼 모양으로 만들지 마라. 이유: 개요·SKU·재고 화면에는 Primary 버튼이 없다.
- 빈 상태의 제목·설명 문장, 재고 안내 문장의 글자를 바꾸지 마라. 이유: 기존 테스트와 BROWSER_TESTING이 이 문장을 쓴다.
- 알림 띠와 오류 화면을 이 step에서 만들지 마라. 이유: 다음 step들의 범위다.
- `src/lib/`의 함수 동작을 바꾸지 마라.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 이 브랜치에서 고쳤고, 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
