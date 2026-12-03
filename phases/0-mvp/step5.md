# Step 5: app-shell

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/CLAUDE.md`
- `/docs/ARCHITECTURE.md` (패턴, lib/store·DataProvider 시그니처, 데이터 흐름, 오류 처리)
- `/docs/PRD.md` (화면 `/`, 공통 요소, F1·F6, 상태별 화면)
- `/docs/UI_GUIDE.md`
- 이전 산출물: `/src/types/index.ts`, `/src/lib/metrics/dashboard.ts`(`computeDashboard`), `/src/lib/metrics/settings.ts`, `/src/lib/import/importFile.ts`·`apply.ts`, `/src/lib/sample/generate.ts`, `/src/lib/format.ts`, `/src/app/layout.tsx`, `/src/app/page.tsx`, `/src/app/page.test.tsx`, `/vitest.config.ts`

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

저장, 상태 Provider, 앱 레이아웃, 오류 화면, 개요(`/`) 화면을 만든다. `idb-keyval`과 `recharts`를 설치한다. 모든 `.ts`·`.tsx`는 테스트를 먼저 쓴다(페이지·레이아웃·error 파일 제외). 컴포넌트 테스트는 `// @vitest-environment jsdom`.

1. **`src/lib/store.ts`** — `load()`, `save(dataset, settings)`, `clear()` (idb-keyval, 키 `'sellerdesk'`)
   - 레코드 `{ v: 1, dataset, settings }`. `load`는 `v !== 1`이거나 `dataset`·`settings` 모양이 틀리면 `null`.
   - 모든 함수는 try/catch로 감싸 예외를 던지지 않는다(`save` 실패 → `false`, `load` 실패 → `null`).
   - 테스트는 `vi.mock('idb-keyval')`로 한다.
2. **`src/providers/DataProvider.tsx`** (`'use client'`) — `DataProvider`와 `useData()`
   - 마운트 시 `load()` → 있으면 `mode: 'user'`, 없으면 `generateSample()`로 `mode: 'sample'`. 끝나면 `ready: true`. 그 전에는 `model: null`.
   - `model = useMemo(() => computeDashboard(dataset, settings, period))`. `period` 기본값 `'last_4_weeks'`.
   - `upload(files: File[])`: 각 파일을 `new Uint8Array(await file.arrayBuffer())`로 읽어 `importFile` → `applyImport(mode === 'sample' ? null : dataset, results)`. 반영된 결과가 하나라도 있을 때만 데이터 교체·`mode: 'user'`·`save()`. 결과 배열을 돌려준다.
   - `updateSettings(s)`: `validateSettings`가 사유를 돌려주면 반영하지 않고 그 사유를 반환. 통과하면 반영하고, 내 데이터 모드면 `save()`. 샘플 모드에서는 저장하지 않는다.
   - `reset()`: `clear()` 후 샘플 모드로.
   - `storageError`: `save()`가 처음 실패하면 `true`(한 번 켜지면 유지).
   - 테스트: 저장된 데이터 없음 → 샘플 모드, 있음 → 내 데이터 모드, 업로드 후 모드 전환, 전부 실패한 업로드는 모드 유지, 설정 검증 실패, 저장 실패 → `storageError`, `reset`.
3. **레이아웃** — `src/app/layout.tsx`(서버 컴포넌트)가 `<DataProvider><AppShell>{children}</AppShell></DataProvider>`를 렌더링한다.
   - `src/components/AppShell.tsx`: 사이드바(메뉴 5개: 개요 `/`, SKU 성과 `/sku`, 재고·발주 `/inventory`, 주간 리포트 `/report`, 데이터 `/data`. `usePathname`으로 활성 표시. 768px 미만은 상단 가로 메뉴), 샘플 모드 배너("샘플 데이터입니다 · 내 데이터 올리기" → `/data`), 저장 실패 알림(`storageError`), 푸터(GitHub 저장소 `https://github.com/kanghyunuk-dev/sellerdesk` 링크).
4. **`src/app/error.tsx`** (`'use client'`) — "문제가 생겼습니다" + [다시 시도](`reset()`) + [저장 데이터 지우기](`clear()` 후 `location.reload()`). `DataProvider`에 의존하지 않는다.
5. **개요 `src/app/page.tsx`** (`'use client'`) — `ready`가 아니면 "불러오는 중…". 순서:
   - `GuideCard`: 3단계 안내(① 경고 SKU 보기 → 첫 `ad_loss` 항목의 `href` 또는 `/sku` ② 리포트에서 AI 코멘트 생성 → `/report` ③ 엑셀 받기 → `/report`). [닫기] 상태는 `localStorage` 키 `sellerdesk.guide.dismissed`(try/catch, 마운트 후 읽기).
   - `WarningList`: `model.warnings`.
   - `KpiCards`: 매출·순이익·마진율·광고비(현재 주 값 + `formatDelta`). 마진율 증감은 `formatPpDelta`("+1.2%p"). `report`가 없으면 "완성된 주가 없습니다".
   - `RuleSummary`: `model.summary` 3줄.
   - `ActionList`: `model.actions`(최대 8개 + "외 n건"), 각 항목은 `href` 링크. 없으면 "확인할 항목이 없습니다".
   - `TrendChart`: Recharts 막대(매출)+선(순이익). 페이지에서 `next/dynamic`(`ssr: false`)으로 불러온다.
   - step 0의 `src/app/page.test.tsx`는 지우거나, `useData`를 mock해 새 개요 화면에 맞게 고친다.
6. 숫자 표시는 모두 `lib/format`을 쓰고, 컴포넌트 안에서 계산하지 않는다. 사용자 값은 텍스트로만 렌더링한다.

**테스트 팁**: jsdom에는 `ResizeObserver`가 없으니 `TrendChart` 테스트에 간단한 mock을 둔다. `next/navigation`의 `usePathname`은 `vi.mock`으로 대체한다.

## Acceptance Criteria

```bash
npm run lint
npm run build
npm run test
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. `npm run build` 출력에 오류·경고가 없는지 본다. `npm run dev`처럼 끝나지 않는 명령은 실행하지 않는다(세션이 멈춘다).
3. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/hooks/` 같은 새 폴더 없음, 상태는 DataProvider 하나)
   - ADR 기술 스택을 벗어나지 않았는가?
   - CLAUDE.md CRITICAL 규칙을 위반하지 않았는가? (컴포넌트에서 계산 금지, `dangerouslySetInnerHTML` 금지)
4. 결과에 따라 `phases/0-mvp/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"` (만든 컴포넌트 이름 포함)
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `/sku`, `/inventory`, `/report`, `/data` 페이지를 만들지 마라. 이유: step 6~8의 범위다. 사이드바 링크만 둔다.
- 샘플 모드에서 데이터를 저장하지 마라. 이유: 샘플은 매번 생성하고, 저장 레코드는 내 데이터만 담는다.
- `localStorage`에 데이터를 저장하지 마라(안내 카드 닫힘 여부만 예외). 이유: 저장은 `lib/store.ts` 한 곳이다(ADR-002).
- 상태 관리 라이브러리(zustand, redux 등)를 추가하지 마라. 이유: Context 하나로 충분하다(ADR-006).
- 기존 테스트를 깨뜨리지 마라
