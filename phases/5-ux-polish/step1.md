# Step 1: report-export

결정할 일 문구와 엑셀 머리글·빈 상품명 칸을 `docs/UX_GUIDE.md`의 표기 규칙에 맞춘다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "결정할 일 문구" 행
- `/docs/UX_GUIDE.md`의 "문구" 절(빠진 값 표기, 리포트한 주는 날짜로 쓴다)
- `/docs/BROWSER_TESTING.md`의 S5-6
- `/src/lib/report/decisions.ts`, `/src/lib/report/decisions.test.ts`
- `/src/lib/report/workbook.ts`, `/src/lib/report/workbook.test.ts`
- `/src/lib/format.ts`(`formatWeek`)
- 이전 step에서 고친 `/src/lib/metrics/summary.ts`

## 작업

테스트를 먼저 고친 뒤 구현을 고친다.

### 1. 광고 축소 문구 (`src/lib/report/decisions.ts`)

- `광고 축소 검토 — ${reason}, 지난주 광고비 ${…}`에서 "지난주 "를 뺀다: `광고 축소 검토 — ${reason}, 광고비 ${formatKrw(row.ad_spend_krw)}`.
- 테스트 (`decisions.test.ts`): 광고 축소 기대값 두 개에서 "지난주 "만 뺀다.

### 2. 엑셀 (`src/lib/report/workbook.ts`)

- KPI 시트 머리글을 화면 KPI 표와 같게 한다: `지표`, `formatWeek(report.week)`, `전주 ${formatWeek(report.prev_week)}`, `증감`. 샘플이면 `지표 | 11/23~11/29 | 전주 11/16~11/22 | 증감`이다. 열 너비는 날짜가 잘리지 않게 필요하면 늘린다.
- SKU 상세 시트의 `순이익(원)` 머리글을 `순이익(원, 환불 제외)`로 바꾼다(KPI 시트 지표 이름과 같은 말).
- 상품 마스터에 없는 SKU(`name === null`)의 상품명 칸: 결정할 일 시트와 SKU 상세 시트 모두 빈 칸 대신 `상품 마스터에 없음`을 넣는다. 숫자 칸의 계산 불가 값은 지금처럼 빈 칸으로 둔다.
- 테스트 (`workbook.test.ts`):
  - KPI 시트 머리 행 기대값을 `[undefined, '지표', '11/23~11/29', '전주 11/16~11/22', '증감']`로 바꾼다.
  - SKU 상세 시트 머리 행 전체를 확인하는 단언을 더한다: `[undefined, 'SKU', '상품명', '아마존 매출(원)', '쿠팡 매출(원)', '순이익(원, 환불 제외)', '마진율', '광고비(원)', 'ACoS', '손익분기 ACoS', '광고 상태']`.
  - `name`이 `null`인 결정할 일·SKU 행을 가진 리포트로 두 시트의 상품명 칸이 `상품 마스터에 없음`인지 확인한다.
  - 나머지 기대값(시트 이름과 순서, 수식 없음, 숫자 서식, 전주 데이터 없음 처리, AI 코멘트 위치)은 그대로 둔다.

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
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가?
3. 결과에 따라 `phases/5-ux-polish/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 시트를 더하거나 빼지 말고, 시트 이름과 순서를 바꾸지 마라. 이유: `docs/BROWSER_TESTING.md` S5-6이 요약, 결정할 일, KPI, SKU 상세를 확인한다.
- 숫자 칸에 글자를 넣지 마라(KPI 시트의 "전주 데이터 없음"은 지금 그대로 둔다). 이유: 엑셀에서 합계와 정렬을 할 수 있게 한 명세다.
- 셀에 수식을 넣지 마라. 이유: 사용자 값으로 만든 수식은 수식 주입이 된다.
- `src/lib/metrics/`, `src/components/`, `src/app/`, `src/types/`를 고치지 마라. 이유: 다른 step의 범위다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라. 바꿀 수 있는 기대값은 위에 적은 광고 축소 문구와 KPI 머리 행뿐이다.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
