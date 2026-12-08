# Step 2: ui-wording

화면의 빠진 값 표기, 보조 색, KPI 표 머리글, 개요 순이익 용어, 접근성 상태 문구를 `docs/UX_GUIDE.md`와 `docs/DESIGN.md`에 맞춘다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/UX_GUIDE.md`의 "문구" 절(빠진 값 표기, 리포트한 주는 날짜로 쓴다, 빈 목록 문구), 진행 중 문구의 `role="status"` 규칙
- `/docs/DESIGN.md`의 색 표(보조 `text-neutral-500`, "—"·비활성 `text-neutral-400`)와 용어 툴팁 절
- `/docs/PRD.md`의 "상태별 화면" 표
- `/docs/BROWSER_TESTING.md`의 S1-4, S5-3, S9-5, S9-6
- `/src/components/Card.tsx`, `KpiCard.tsx`, `KpiCompareTable.tsx`, `SkuTable.tsx`, `ReorderTable.tsx`, `OverdueTable.tsx`, `ActionList.tsx`, `ExcelDownloadButton.tsx`, `TermTooltip.tsx`와 각 테스트
- `/src/app/page.tsx`, `/src/app/page.test.tsx`
- 이전 step에서 고친 `/src/lib/metrics/summary.ts`, `/src/lib/report/workbook.ts`

## 작업

테스트를 먼저 고친 뒤 구현을 고친다. 컴포넌트 테스트는 파일 맨 위 `// @vitest-environment jsdom`을 유지한다.

### 1. "전주 데이터 없음"을 보조 색으로

- `KpiCard.tsx`: `previousMissing`일 때 증감 줄의 "전주 데이터 없음"은 `text-neutral-500`이다. 증감이 `null`이라 "—"를 보일 때와 값이 "—"일 때는 지금처럼 `text-neutral-400`이다.
- `KpiCompareTable.tsx`: 전주가 없을 때 전주 칸의 "전주 데이터 없음"은 `text-neutral-500`이다. 증감 칸의 "—"와 값이 "—"인 칸은 지금처럼 `text-neutral-400`이다.
- 테스트: `KpiCard.test.tsx`의 "전주 데이터가 없으면…" 테스트 기대 색을 `text-neutral-500`으로 바꾼다(테스트 이름도 맞게). `KpiCompareTable.test.tsx`의 "전주가 없으면…" 테스트는 전주 칸 4개는 `text-neutral-500`, 증감 칸 "—" 4개는 `text-neutral-400`으로 나눠 확인한다.

### 2. KPI 표 머리글 (`KpiCompareTable.tsx`)

- 직전 완성 주 열 머리글 `지난주 {formatWeek(week)}`를 `{formatWeek(week)}`로 바꾼다. 전주 열 `전주 {formatWeek(prevWeek)}`는 그대로다.
- 테스트: 머리글 기대값을 `['지표', '11/23~11/29', '전주 11/16~11/22', '증감']`로 바꾼다.

### 3. 상품 마스터에 없는 SKU의 상품명

- `SkuTable.tsx`, `ReorderTable.tsx`, `OverdueTable.tsx`: `name === null`이면 상품명 칸에 `상품 마스터에 없음`을 `whitespace-nowrap text-neutral-500`으로 보인다(지금은 SKU 표가 "상품 마스터 없음"·`text-neutral-400`, 나머지 두 표가 "—"다).
- `ActionList.tsx`: 상품 마스터에 없는 SKU는 `title`이 SKU와 같아서 "X-1 X-1"처럼 두 번 나온다. `item.title !== item.sku`일 때만 보조 색 SKU를 덧붙인다.
- 테스트: 세 표의 상품명 없는 행 기대값을 `상품 마스터에 없음`과 `text-neutral-500`으로 바꾼다. `ActionList.test.tsx`에 `title`과 `sku`가 같으면 SKU 글자가 링크 안에 한 번만 있는 테스트를 더한다.

### 4. 쿠팡 미납 빈 문구 (`OverdueTable.tsx`)

- `미납 발주가 없습니다.`의 마침표를 빼 `미납 발주가 없습니다`로 한다(UX_GUIDE: 한 줄 상태 문구는 마침표 없이).
- 테스트 기대값도 같이 바꾼다.

### 5. 개요 순이익 용어 (`Card.tsx`, `KpiCard.tsx`, `src/app/page.tsx`)

- `Card`의 `title` 타입을 `ReactNode`로 넓힌다. 기존 사용처는 그대로 문자열을 넘긴다.
- `KpiCard`에 `tip?: string` prop을 더한다. 있으면 라벨을 `<TermTooltip tip={tip}>{label}</TermTooltip>`로 감싸 카드 제목에 넣는다.
- 개요(`src/app/page.tsx`)의 순이익 카드: `label="순이익(환불 제외)"`, `tip={TERM_TIPS.profit}`. `/report` KPI 표와 같은 말과 툴팁이다.
- 테스트: `KpiCard.test.tsx`에 `tip`을 주면 라벨이 제목 안에 있고 포커스하면 툴팁에 `tip` 글자가 보이는 테스트를 더한다. `src/app/page.test.tsx`의 KPI 제목 기대값에서 `순이익`을 `순이익(환불 제외)`로 바꾼다.

### 6. 엑셀 만드는 중 상태 알림 (`ExcelDownloadButton.tsx`)

- 버튼 옆에 늘 렌더링되는 `<span role="status" className="sr-only">`를 둔다. 만드는 동안에만 `만드는 중…`을 넣고, 아닐 때는 비운다. 버튼 글자("만드는 중…" ↔ "엑셀 다운로드")와 실패 문구(`role="alert"`)는 지금 그대로다.
- 테스트: 만드는 동안 `getByRole('status')`가 `만드는 중…`을 담고, 끝나면 비어 있는지 확인한다. 기존 버튼 상태·다운로드 기대값은 그대로 둔다.

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·수정 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (새 파일 없음)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (사용자 값은 텍스트로만 렌더링, `dangerouslySetInnerHTML` 없음)
3. 결과에 따라 `phases/5-ux-polish/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `npm run dev`(`next dev`)를 실행하지 마라. 이유: 같은 폴더에서 이미 개발 서버가 돌고 있다.
- 개요에 "주간 리포트 →" 링크를 더하지 마라. 이유: 4순위로 미뤘다.
- `DecisionList`의 "이번 주 결정할 일은 없습니다"와 KPI 표의 +/− 증감 표기를 바꾸지 마라. 이유: 바꾸지 않기로 정했다.
- "—" 칸의 색(`text-neutral-400`)을 바꾸지 마라. 이유: DESIGN.md가 "—"와 비활성에만 연한 회색을 쓰도록 정했다.
- `src/lib/`, `src/types/`를 고치지 마라. 이유: 앞 step의 범위다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라. 바꿀 수 있는 기대값은 위 1~6에 적은 것뿐이다.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
