# Step 2: report-export

엑셀 요약 시트에 경고를 넣고, 빠진 테스트를 더한다. 문서(`docs/PRD.md` F3, `docs/ARCHITECTURE.md`의 lib/report 경계와 데이터 흐름)는 이 브랜치에서 이미 고쳤다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/PRD.md`의 F3 주간 리포트
- `/docs/ARCHITECTURE.md`의 "모듈 경계" lib/report(`toWorkbook(report, warnings, comment?)`)와 "데이터 흐름"
- `/docs/DATA_SPEC.md`의 "경고 (`warnings`)", "결정할 일 문구" 행
- `/src/lib/report/workbook.ts`, `/src/lib/report/workbook.test.ts`
- `/src/lib/report/decisions.ts`, `/src/lib/report/decisions.test.ts`
- `/src/components/ExcelDownloadButton.tsx`, `/src/components/ExcelDownloadButton.test.tsx`
- `/src/app/report/page.tsx`, `/src/app/report/page.test.tsx`
- 이전 step에서 바꾼 `/src/lib/metrics/dashboard.ts`(`warnings` 문장)

## 작업

테스트를 먼저 쓰고, 실패를 확인한 뒤 구현을 고친다.

### 1. 엑셀 요약 시트의 "확인이 필요한 데이터"

엑셀만 받는 사람은 순이익이 일부 SKU만 더한 값인지, 쿠팡 매출이 빠졌는지 알 수 없다.

- 시그니처: `toWorkbook(report: WeeklyReport, warnings: string[], comment?: string | null): Promise<ArrayBuffer>`.
- 요약 시트에서 3줄 요약 행들 바로 다음에, `warnings`가 하나 이상이면 빈 행, `['확인이 필요한 데이터']` 행, 경고마다 `[String(번호), 경고 문장]` 행을 넣는다(3줄 요약과 같은 모양). 경고가 없으면 이 묶음을 넣지 않는다.
- AI 코멘트 묶음은 지금처럼 맨 뒤다(경고가 있으면 경고 묶음 다음).
- 경고 문장에는 사용자 SKU가 들어가므로 텍스트 셀로만 저장한다. 수식으로 만들지 않는다.
- `ExcelDownloadButton`: props를 `{ report: WeeklyReport; warnings: string[] }`로 바꾸고 `toWorkbook(report, warnings)`를 부른다. 파일 이름과 "만드는 중…" 동작은 그대로다.
- `src/app/report/page.tsx`: `<ExcelDownloadButton report={report} warnings={warnings} />`(`warnings`는 이미 `model`에서 꺼내 쓰고 있다).
- 테스트:
  - `workbook.test.ts`: 경고 2개를 넘기면 3줄 요약 다음에 "확인이 필요한 데이터"와 번호 붙은 두 줄이 있고, AI 코멘트가 그 뒤에 온다. 경고가 빈 배열이면 "확인이 필요한 데이터"가 어느 셀에도 없다(샘플).
  - 기존 `toWorkbook(report, comment)` 호출은 `toWorkbook(report, [], comment)`로 바꾼다(시그니처 변경만, 기대값은 그대로).
  - `ExcelDownloadButton.test.tsx`: `toWorkbook`이 `report`와 `warnings`로 불리는지 확인한다.

### 2. 수식처럼 보이는 값 (`workbook.test.ts`)

지금 테스트는 `=`로 시작하는 값만 확인한다. 스프레드시트는 `+`, `-`, `@`로 시작하는 값도 수식으로 읽을 수 있다.

- `+1+1`, `-2+2`, `@SUM(A1)`로 시작하는 SKU·상품명·AI 코멘트·경고 문장이 모두 수식이 아닌 텍스트 셀로 저장되고, 값이 그대로인지 확인하는 테스트를 더한다. 이미 있는 `readWorkbook` 도우미의 "수식 셀 없음" 검사를 쓴다.
- 테스트가 실패하면(exceljs가 수식으로 저장하면) 그 값만 텍스트로 저장되게 고친다. 값 앞에 글자를 덧붙여 바꾸지 마라(화면과 같은 값이어야 한다).

### 3. 품절 위험인데 추천 수량이 없는 결정할 일 (`decisions.test.ts`)

- `status: 'risk'`, `suggested_qty: null`인 발주 행 → `발주 수량 계산 불가 — 소진 예상 24일 < 기준 54일`(DATA_SPEC 예시와 같은 모양) 테스트를 더한다. 품절이면서 `null`인 테스트는 이미 있다.
- 테스트가 실패하면 `decisions.ts`를 DATA_SPEC 문구에 맞게 고친다.

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·추가 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md의 `toWorkbook(report, warnings, comment?)` 경계를 따르는가?
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음, exceljs 그대로)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib`에서 react·next import 없음, 사용자 값은 텍스트로만)
3. 결과에 따라 `phases/6-review-fixes/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `npm run dev`(`next dev`)를 실행하지 마라. 이유: 같은 폴더에서 이미 개발 서버가 돌고 있다.
- 시트 이름·순서, 기존 머리글, 결론·3줄 요약 문장, 파일 이름을 바꾸지 마라. 이유: 이번 수정은 경고 묶음 추가뿐이다.
- 경고 문장을 엑셀에서 따로 만들지 마라. `model.warnings`를 그대로 쓴다. 이유: 화면과 엑셀이 같은 문장이어야 한다.
- `src/lib/metrics/`의 계산과 경고, 개요·SKU·재고 화면을 고치지 마라. 이유: 이 step의 범위가 아니다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 고쳤고 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라. 바꿀 수 있는 것은 `toWorkbook`·`ExcelDownloadButton` 호출 모양뿐이다.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지). 이유: 이 브랜치는 push된다.
