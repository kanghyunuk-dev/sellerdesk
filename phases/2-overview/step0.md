# Step 0: data-provider

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/AGENTS.md` (컴포넌트와 Provider도 렌더링 테스트를 먼저 쓴다, 테스트 파일 맨 위 `// @vitest-environment jsdom`)
- `/docs/ARCHITECTURE.md` (`components/DataProvider`, 상태 관리, 데이터 흐름)
- `/docs/PRD.md` (F1 첫 방문)
- `/src/types/index.ts`
- `/src/lib/metrics/dashboard.ts` (`computeDashboard`), `/src/lib/metrics/settings.ts` (`DEFAULT_SETTINGS`), `/src/lib/sample/generate.ts` (`generateSample`)
- `/vitest.config.mts`, `/vitest.setup.ts`

이전 phase에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

테스트(`src/components/DataProvider.test.tsx`)를 먼저 쓰고 `src/components/DataProvider.tsx`를 구현한다. 파일 첫 줄은 `'use client'`다.

이번 phase는 **샘플 모드만** 만든다. 브라우저 저장(`lib/store`), 업로드, 설정 변경, 초기화는 4순위 phase에서, AI 코멘트는 5순위 phase에서 이 Provider에 더한다.

```ts
export interface DataContextValue {
  ready: boolean;
  mode: 'sample' | 'user';
  dataset: Dataset | null;
  settings: Settings;
  model: DashboardModel | null;
}
export function DataProvider({ children }: { children: React.ReactNode }): JSX.Element;
export function useData(): DataContextValue;
```

- 첫 렌더: `ready = false`, `mode = 'sample'`, `dataset = null`, `settings = DEFAULT_SETTINGS`, `model = null`.
- `useEffect`에서 `generateSample()`로 샘플을 만들고 `computeDashboard(dataset, settings)`로 `model`을 만든 뒤 `ready = true`로 바꾼다. 샘플은 저장하지 않는다.
  - 이유: 4순위에서 브라우저 저장소를 비동기로 읽게 되므로 지금부터 "불러오는 중 → 준비됨" 흐름을 쓴다. 서버 렌더링에서 계산하지 않는다.
- `model`은 `dataset`·`settings`가 바뀔 때만 다시 계산한다(`useMemo` 등).
- `useData()`를 Provider 밖에서 부르면 `Error('useData는 DataProvider 안에서만 쓸 수 있습니다')`를 던진다.
- 계산은 `computeDashboard` 하나로만 한다. Provider 안에서 다른 계산을 하지 않는다.

### 테스트 (반드시 포함, jsdom)

- Provider 안의 테스트용 컴포넌트가 `ready`가 된 뒤 `mode = 'sample'`, `model.base_date = '2026-11-29'`, `settings.fx_krw_per_usd = 1400`을 본다
- `model.actions.length = 3` (샘플의 광고 손실·품절 위험·쿠팡 미납)
- Provider 밖에서 `useData()`를 부르면 오류

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # DataProvider 테스트 포함 전체 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (React 상태는 `DataProvider` 하나)
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가?
3. 결과에 따라 `phases/2-overview/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `upload`, `updateSettings`, `reset`, `storageError`, `aiComment`를 지금 만들지 마라. 이유: 4·5순위 phase에서 테스트와 함께 더한다.
- `idb-keyval`이나 `localStorage`를 쓰지 마라. 이유: 브라우저 저장은 `lib/store.ts` 한 곳에서만 하고, 4순위 phase에서 만든다 (ADR-003).
- `src/hooks/`, `src/providers/` 폴더를 만들지 마라. 이유: ARCHITECTURE.md 목록에 없는 폴더다.
- `layout.tsx`와 `page.tsx`를 고치지 마라. 이유: 다음 step에서 다룬다.
- 기존 테스트를 깨뜨리지 마라
