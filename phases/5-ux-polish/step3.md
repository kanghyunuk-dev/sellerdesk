# Step 3: review-fixes

PR 리뷰에서 나온 사소한 문제 2건을 고친다. 문서(`docs/DATA_SPEC.md` 리포트 결론, `docs/ARCHITECTURE.md`의 `ActionItem`)는 이미 이 브랜치에서 고쳤다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "리포트 결론" 행(0건 문구)
- `/docs/ARCHITECTURE.md`의 `ActionItem`과 "상품 마스터에 없는 SKU의 `name`" 줄
- `/docs/UX_GUIDE.md`의 "문구" 절(빠진 값 표기, 빈 목록 문구)
- `/src/types/index.ts`의 `ActionItem`, `DecisionItem`
- `/src/lib/metrics/summary.ts`, `/src/lib/metrics/summary.test.ts`
- `/src/lib/metrics/dashboard.ts`(`buildActions`), `/src/lib/metrics/dashboard.test.ts`
- `/src/components/ActionList.tsx`, `/src/components/ActionList.test.tsx`
- `/src/components/DecisionList.tsx`, `/src/components/DecisionList.test.tsx`
- `/src/components/SkuTable.tsx`(상품 마스터에 없음 표기의 기존 모양)

## 작업

테스트를 먼저 고친 뒤 구현을 고친다.

### 1. 결정할 일 0건 문구

- `src/lib/metrics/summary.ts`의 `reportHeadline`: 판단이 0건이면 `이번 주 결정할 일은 없습니다` 대신 `결정할 일이 없습니다`.
- `src/components/DecisionList.tsx`의 빈 상태도 `결정할 일이 없습니다`.
- 테스트: `summary.test.ts`의 0건 결론 기대값(`… · 결정할 일이 없습니다`)과 `DecisionList.test.tsx`의 빈 상태 기대값을 바꾼다. `summary.test.ts`·`KpiCompareTable.test.tsx` fixture의 `headline` 문자열도 새 문구로 맞춘다(동작에는 영향 없음).

### 2. 확인 필요·결정할 일 목록의 빠진 상품명

지금 리포트 ② 결정할 일은 상품명이 없으면 상품명 자리에 SKU를 그대로 보이고, 개요 확인 필요는 `ActionItem.title`이 "상품명, 없으면 SKU"라 같은 문제가 있다. 표와 엑셀은 이미 "상품 마스터에 없음"을 쓴다.

- `src/types/index.ts`의 `ActionItem`에서 `title: string`을 `name: string | null`로 바꾼다(`DecisionItem`과 같은 모양). 다른 필드는 그대로다.
- `src/lib/metrics/dashboard.ts`의 `buildActions`: `title: row.name ?? row.sku` 세 곳을 `name: row.name`으로 바꾼다.
- `ActionList.tsx`, `DecisionList.tsx`: 상품명 자리에 `name`이 있으면 지금처럼 굵은 상품명, `null`이면 `<span className="font-normal text-neutral-500">상품 마스터에 없음</span>`을 보인다. 그 뒤에 보조 색 SKU를 늘 붙인다(이번 PR에서 넣은 `title !== sku` 조건은 없앤다). 사용자 값은 텍스트로만 렌더링한다.
- 테스트:
  - `dashboard.test.ts`의 `actions` 기대값에서 `title`을 `name`으로 바꾼다. 상품 마스터에 없는 SKU(`OUT/1`)는 `name: null`이다.
  - `ActionList.test.tsx`: fixture의 `title`을 `name`으로 바꾸고, "제목이 SKU와 같으면…" 테스트를 "상품명이 없으면 `상품 마스터에 없음`(보조 색)과 SKU를 보인다" 테스트로 바꾼다.
  - `DecisionList.test.tsx`: `name`이 `null`인 항목이 `상품 마스터에 없음`(보조 색)과 SKU를 보이는 테스트를 더한다.
  - 이 밖에 `ActionItem`을 만드는 테스트가 있으면 `title`을 `name`으로만 바꾼다.

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·수정 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조와 타입(`ActionItem { kind; sku; name; detail; href }`)을 따르는가?
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib`에서 react·next import 없음, `dangerouslySetInnerHTML` 없음)
3. 결과에 따라 `phases/5-ux-polish/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `npm run dev`(`next dev`)를 실행하지 마라. 이유: 같은 폴더에서 이미 개발 서버가 돌고 있다.
- `ActionItem`의 `kind`, `detail`, `href`와 확인 필요 순서·근거 문구를 바꾸지 마라. 이유: 이번 수정 범위는 상품명 필드뿐이다.
- `WeeklyReport`, `DecisionItem` 타입과 엑셀(`src/lib/report/workbook.ts`)을 바꾸지 마라. 이유: 이미 "상품 마스터에 없음"을 쓴다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 고쳤고 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라. 바꿀 수 있는 기대값은 위 1·2에 적은 것뿐이다.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지). 이유: 이 브랜치는 이미 push되어 있다.
