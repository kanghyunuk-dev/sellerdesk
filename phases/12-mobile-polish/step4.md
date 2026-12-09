# Step 4: review-fixes

리뷰와 390px 브라우저 확인에서 나온 두 가지를 고친다.
- KPI 카드의 큰 금액이 좁은 화면에서 카드 밖으로 넘친다.
- 페이지 머리 부제가 날짜 중간에서 줄을 바꾼다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DESIGN.md`의 다음 절:
  - "KPI 카드" 절: 768px 미만은 숫자 `text-lg`, 넘치면 `overflow-wrap: anywhere`.
  - "페이지 머리" 절: 부제는 날짜 중간에서 줄을 바꾸지 않는다.
  - "타이포그래피" 표.
- `/docs/BROWSER_TESTING.md`의 S14-2
- `/src/components/KpiCard.tsx`와 `KpiCard.test.tsx`
- `/src/components/PageHeader.tsx`와 `PageHeader.test.tsx`

## 작업

### 1. KPI 카드 숫자 크기 (`src/components/KpiCard.tsx`)

현재 숫자 `<p>`는 `text-2xl font-semibold tabular-nums`다. 390px 화면의 2열 카드는 안쪽 폭이 약 137px다. 그래서 문제가 둘 생긴다.
- "24,825,330원"에서 "원"이 다음 줄로 내려간다.
- "124,825,330원"(약 152px)은 카드 밖으로 넘친다.

고칠 내용:
- 숫자 `<p>`의 크기를 `text-lg md:text-2xl`로 바꾼다. `font-semibold tabular-nums`와 색 클래스는 그대로 둔다.
- 같은 `<p>`에 `[overflow-wrap:anywhere]`를 더한다. Tailwind v4의 `wrap-anywhere` 유틸리티가 이 저장소에서 빌드되면 그것을 써도 된다. 둘 중 하나만 쓴다.
- 증감 줄(`text-xs`)과 라벨은 바꾸지 않는다.
- 주간 리포트 결론(`ReportHeadline`)의 `text-2xl`은 바꾸지 않는다. 그 칸은 좁은 화면에서 한 열을 다 쓰므로 넘치지 않는다.

테스트를 먼저 쓴다. `KpiCard.test.tsx`에서 숫자 요소에 다음을 확인한다.
- `text-lg`, `md:text-2xl`, 줄바꿈 클래스가 있다.
- `text-2xl`(접두사 없는 것)은 없다.

### 2. 부제의 날짜 중간 줄바꿈 막기 (`src/components/PageHeader.tsx`)

390px에서 부제 "기준일 2026-11-29 · 직전 완성 주 2026-11-23 ~ 2026-11-29 · 전주 11/16~11/22와 비교"가 "2026-" / "11-29"처럼 날짜의 `-`에서 끊긴다.

고칠 내용:
- `PageHeader`가 문자열 `subtitle`을 그릴 때, 아래 날짜 조각을 `<span className="whitespace-nowrap">`으로 감싼다. 나머지 글자는 그대로 텍스트로 둔다.
  - `YYYY-MM-DD` 형식(`\d{4}-\d{2}-\d{2}`)
  - `M/D~M/D` 형식(`\d{1,2}\/\d{1,2}~\d{1,2}\/\d{1,2}`)
- 날짜 범위 "2026-11-23 ~ 2026-11-29"는 `~` 앞뒤 공백에서 줄을 바꿔도 된다. 두 날짜를 각각 감싸면 된다.
- 부제의 글자 내용(`textContent`)은 바뀌지 않아야 한다. `periodSubtitle`의 반환 문자열은 그대로 둔다.
- 조각 나누기는 `String.prototype.split`에 캡처 그룹 정규식을 쓰는 정도로 한다. 새 파일이나 새 유틸 모듈을 만들지 않는다. `PageHeader.tsx` 안의 작은 함수면 된다.
- 사용자 값은 텍스트로만 렌더링한다(`dangerouslySetInnerHTML` 금지).

테스트를 먼저 쓴다. `PageHeader.test.tsx`에 다음을 추가한다.
- 위 부제에서 `2026-11-29`, `2026-11-23`, `11/16~11/22`가 각각 `whitespace-nowrap` 요소 안에 있다.
- 부제 `<p>`의 `textContent`가 원래 문자열과 같다.
- 날짜가 없는 부제(예: "기준일 없음")는 감싸는 요소 없이 그대로 그려진다.

## Acceptance Criteria

```bash
npm run lint
npm run build
npm run test
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (새 파일 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (사용자 값은 텍스트로만)
3. 결과에 따라 `phases/12-mobile-polish/index.json`의 step 4를 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `ReportHeadline`, `TrendChart`, `Sidebar`, `AppShell`은 고치지 마라. 이유: 이번 수정 범위가 아니고, 브라우저 확인을 이미 통과했다.
- `periodSubtitle`의 반환 문자열을 바꾸지 마라. 이유: 다른 테스트와 문서(DESIGN 페이지 머리)가 이 문자열을 기준으로 한다.
- `src/lib/report/markdown.ts`와 `src/lib/metrics/summary.ts`는 고치지 마라. 이유: 상품명은 가져올 때 이미 앞뒤 공백이 지워지고 빈 값은 거부된다(`src/lib/import/values.ts`의 `parseCell`).
- 기존 테스트를 깨뜨리거나 약하게 만들지 마라.
