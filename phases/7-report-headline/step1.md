# Step 1: headline-text

주간 리포트 결론 문장(`reportHeadline`)을 `docs/DATA_SPEC.md`의 새 형식으로 바꾼다. 이 문장은 엑셀 요약 시트의 결론과 (6순위) 메신저용 글의 첫 줄에 그대로 들어간다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "리포트 결론" 행
- `/src/lib/metrics/summary.ts`, `/src/lib/metrics/summary.test.ts`
- `/src/lib/metrics/dashboard.ts`(`computeReport`), `/src/lib/metrics/dashboard.test.ts`
- `/src/lib/report/workbook.ts`, `/src/lib/report/workbook.test.ts` (요약 시트의 결론 칸에 `report.headline`을 그대로 쓴다. 고치지 않는다)
- `/src/app/report/page.test.tsx`
- `/src/types/index.ts`의 `WeeklyReport`

## 작업

테스트를 먼저 고친 뒤 구현을 고친다.

### 1. 결론 문장 (`src/lib/metrics/summary.ts`)

```ts
export function reportHeadline(report: Omit<WeeklyReport, 'headline'>): string
```

- 시그니처는 그대로다. 결과를 `${성과}. ${판단}.`으로 바꾼다(성과와 판단을 마침표로 나누고 끝에도 마침표).
- 성과: 지금 그대로다. `report.change`가 있고 `revenue_krw`와 `profit_krw`가 둘 다 `null`이 아니면 `전주 대비 매출 +x%, 순이익 +y%`, 아니면 `${formatWeek(week)} 매출 n원, 순이익 n원`.
- 판단:
  - 합계(`reorder.length + ad_loss.length + overdue.length`)가 0보다 크면 `결정할 일 ${합계}건(${목록})`.
  - 목록은 발주 → 광고 축소 → 쿠팡 미납 순서로, 개수가 0보다 큰 종류만 `${이름} ${개수}`를 `, `로 잇는다. 이름은 `발주`, `광고 축소`, `쿠팡 미납`이다.
  - 합계가 0이면 `결정할 일이 없습니다`.

### 2. 테스트 (`src/lib/metrics/summary.test.ts`의 `reportHeadline`)

기존 세 테스트의 기대값을 바꾸고 하나를 더한다. 기대값은 정확한 문장으로 `toBe` 비교한다. 음수 기호는 `formatChangeRate`가 쓰는 `−`(U+2212)다.

- 기존 1 (매출 +12.3%, 순이익 −4.5%, 발주 2·광고 축소 1·쿠팡 미납 3) → `전주 대비 매출 +12.3%, 순이익 −4.5%. 결정할 일 6건(발주 2, 광고 축소 1, 쿠팡 미납 3).`
- 기존 2 (전주 없음, 0건) → `11/23~11/29 매출 12,345,678원, 순이익 3,456,789원. 결정할 일이 없습니다.`
- 기존 3 (순이익 `null`, 발주 1) → `11/23~11/29 매출 12,345,678원, 순이익 —. 결정할 일 1건(발주 1).`
- 새 테스트 "개수가 0인 종류는 목록에서 뺀다": 기존 1과 같은 `previous`·`change`에 발주 1, 광고 축소 0, 쿠팡 미납 3 → `전주 대비 매출 +12.3%, 순이익 −4.5%. 결정할 일 4건(발주 1, 쿠팡 미납 3).`

### 3. 다른 테스트의 결론 기대값

- `src/lib/metrics/dashboard.test.ts`의 `report.headline` 기대값: 뒷부분 `' · 결정할 일 6건 — 발주 3 · 광고 축소 2 · 쿠팡 미납 1'`을 `'. 결정할 일 6건(발주 3, 광고 축소 2, 쿠팡 미납 1).'`로 바꾼다. 앞부분(`formatWeek`, `formatKrw`로 만든 금액형 성과)은 그대로다.
- `src/app/report/page.test.tsx`: 샘플 결론 문장 기대값만 `전주 대비 매출 +23.3%, 순이익 +26.4%. 결정할 일 3건(발주 1, 광고 축소 1, 쿠팡 미납 1).`로 바꾼다. 화면 코드는 고치지 않는다(다음 step에서 결론 칸을 바꾼다).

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
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib`에서 react·next import 없음)
3. 결과에 따라 `phases/7-report-headline/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `summaryLines`(3줄 요약)와 그 테스트를 고치지 마라. 이유: 이번 범위는 결론 문장뿐이다.
- `결정할 일이 없습니다` 문구를 바꾸지 마라. 이유: 결정할 일 목록의 빈 상태와 같은 문구로 정해져 있다.
- `src/types/index.ts`의 `WeeklyReport`와 `src/lib/report/workbook.ts`를 고치지 마라. 이유: `headline: string`은 그대로이고 엑셀은 이 값을 그대로 쓴다.
- `src/components/`, `src/app/`의 코드(테스트 제외)를 고치지 마라. 이유: 다음 step의 범위다. `src/app/report/page.test.tsx`의 결론 기대값만 예외다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 이 브랜치에서 고쳤고, 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라. 바꿀 수 있는 기대값은 위에 적은 결론 문장뿐이다.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
