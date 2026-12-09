# Step 1: arrow-a11y

KPI 카드와 주간 리포트 결론의 ▲·▼ 기호를 화면 읽기 프로그램에서 숨기고, 같은 자리에 "증가"·"감소" 숨김 글자를 둔다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DESIGN.md`의 "KPI 카드" 절(▲·▼ 숨김 글자 규칙)과 "리포트 결론" 절
- `/docs/UX_GUIDE.md`의 접근성 줄("색만으로 알리지 않는다")
- `/docs/BROWSER_TESTING.md`의 S6-6
- `/src/lib/format.ts`와 테스트 (`formatChangeArrow`, `ChangeArrow`)
- `/src/components/KpiCard.tsx`와 테스트
- `/src/components/ReportHeadline.tsx`와 테스트
- `/src/lib/report/markdown.ts` (`formatChangeArrow(...)?.text`를 쓴다. 바뀌면 안 된다)

## 작업

테스트를 먼저 고치거나 더한 뒤 구현한다.

### 1. `formatChangeArrow`가 방향을 따로 알려 주게 한다 (`src/lib/format.ts`)

- `ChangeArrow`에 필드를 더한다(기존 `text`, `tone`은 그대로 둔다):
  - `direction: 'increase' | 'decrease' | null` — 기호가 있으면 방향, `0.0%`(변화 없음)이면 `null`
  - `magnitude: string` — 기호를 뺀 글자(`23.3%`, `0.9%p`, `0.0%`)
- `text`는 지금과 같다(`▲ 23.3%`). 이유: 메신저용 글이 `text`를 쓴다.
- `format.test.ts`에 증가·감소·변화 없음·`%p`의 `direction`, `magnitude`를 더한다.

### 2. 화면 (`src/components/KpiCard.tsx`, `src/components/ReportHeadline.tsx`)

- 증감을 그릴 때 기호와 숨김 글자를 나눠 그린다:
  ```tsx
  <span aria-hidden="true">▲ </span><span className="sr-only">증가 </span>23.3%
  ```
  KPI 카드는 그 뒤에 지금처럼 ` 전주 대비`가 붙는다. 화면에 보이는 글자와 색은 지금과 같아야 한다(`▲ 23.3% 전주 대비`).
- `direction === null`(변화 없음)이면 기호도 숨김 글자도 없이 `0.0%`만.
- 결론의 성과 칸도 같은 방식이다. 금액형(전주가 없어 금액을 보여 줄 때)은 지금과 같다.
- 두 컴포넌트가 같은 모양을 그리므로 작은 표시 컴포넌트 하나(`src/components/ChangeText.tsx`, 테스트 포함)를 만들어 함께 써도 되고, 각자 그려도 된다.
- 테스트: KPI 카드와 결론에서 ▲ 글자가 `aria-hidden="true"` 요소 안에 있고, 접근 가능한 텍스트에 "증가 23.3%"(감소면 "감소")가 들어 있다. 변화 없음이면 "증가"·"감소"가 없다. 보이는 `textContent`에는 지금처럼 `▲ 23.3%`가 있다(숨김 글자 때문에 기존 `getByText` 검사가 깨지면 검사를 접근 가능한 이름이나 `textContent` 포함 검사로 바꾸되, 확인하던 내용은 그대로 둔다).

## Acceptance Criteria

```bash
npm run lint    # ESLint 에러 없음
npm run build   # 컴파일 에러 없음
npm run test    # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가?
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib/**`에서 react·next import 금지)
3. 결과에 따라 `phases/12-mobile-polish/index.json`의 step 1을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `ChangeArrow.text`의 글자를 바꾸지 마라. 이유: 메신저용 글과 엑셀이 같은 글자를 쓴다.
- 증감 색 판단(긍정·부정·광고비 반대)을 바꾸지 마라. 이유: 이번 범위는 화면 읽기용 글자뿐이다.
- `aria-label`로 덮어써서 보이는 글자와 읽는 글자를 다르게 만들지 마라. 이유: 숨김 글자 방식으로 정했다(DESIGN).
- 기존 테스트를 지우거나 약하게 만들지 마라.
