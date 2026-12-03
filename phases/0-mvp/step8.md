# Step 8: weekly-report

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/CLAUDE.md`
- `/docs/PRD.md` (화면 `/report`, F4, 성공 기준 J1·J4)
- `/docs/ARCHITECTURE.md` (lib/report 시그니처, 보안: 엑셀 수식 금지)
- `/docs/DATA_SPEC.md` (주간 리포트, 3줄 요약, 표시 형식)
- `/docs/UI_GUIDE.md`
- 이전 산출물: `/src/lib/report/weekly.ts`(`buildWeeklyReport`, `ruleSummary`), `/src/lib/format.ts`, `/src/types/index.ts`(`WeeklyReport`), `/src/providers/DataProvider.tsx`, `/src/components/download.ts`(`downloadBinary`), `/src/components/*`(표·배지 스타일)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

주간 리포트 화면과 Markdown·엑셀 내보내기를 만든다. `exceljs`를 설치한다. 테스트를 먼저 쓴다.

1. **`src/lib/report/markdown.ts`** — `toMarkdown(report: WeeklyReport, comment?: string): string`
   - 메신저에 붙여 넣어도 읽히도록 표·`#` 제목을 쓰지 않고 줄과 `- ` 목록만 쓴다.
   - **첫 줄이 결론**: `[주간 리포트 2026-11-23~11-29] ` + `ruleSummary(report)[0]`. 이어서 나머지 요약 2줄.
   - 다음 구역(빈 줄로 구분, 제목은 `[결정할 일]` 형식): `[결정할 일]`(발주: SKU·추천 수량·소진 예상일 / 광고 축소: SKU·ACoS·손익분기 / 쿠팡 미납: PO·SKU·부족 수량, 없으면 "없음"), `[KPI · 전주 대비]`(매출, 순이익, 마진율, 광고비), `[AI 코멘트 · AI 생성, 수치는 위 기준]`(`comment`가 있을 때만), 마지막 줄 `SellerDesk에서 생성`.
   - 숫자는 `lib/format`으로.
2. **`src/lib/report/workbook.ts`** — `toWorkbook(report, comment?): Promise<ArrayBuffer>`
   - 함수 안에서 `await import('exceljs')`로 불러온다(초기 번들에서 제외).
   - 시트: `요약`(기간, 3줄 요약, KPI 표 현재·전주·증감, 결정할 일, AI 코멘트), `SKU`(`sku_rows`), `발주`(`reorder`), `쿠팡 미납`(`overdue`). 머리글 굵게, 열 너비 지정, 숫자는 숫자 셀과 `numFmt`(원 `#,##0`, 달러 `$#,##0.00`, 비율 `0.0%`).
   - 문자열·숫자 셀만 쓴다. exceljs의 `{ formula }` 값을 쓰지 않는다. `=`로 시작하는 사용자 값(SKU, 상품명)도 문자열 셀로 그대로 넣는다(xlsx 문자열 셀은 수식으로 실행되지 않는다).
   - 테스트(node 환경): 만든 버퍼를 exceljs로 다시 읽어 시트 이름, KPI 셀 값, 수식 셀이 없음, `=`로 시작하는 상품명이 문자열 셀로 남는지 확인한다.
3. **`/report` — `src/app/report/page.tsx`** + `src/components/ReportView.tsx`, `src/components/ReportExport.tsx`
   - `report`가 없으면 "완성된 주가 없습니다 · 판매 데이터를 올려 주세요".
   - `ReportView` 순서: 기간 → ① 3줄 요약(`model.summary`) → ② 결정할 일(발주·광고 축소·쿠팡 미납, 각 항목은 해시 링크로 근거 행에 연결) → ③ KPI(전주 대비) → ④ SKU 상세 표(매출 상위 순, 핵심 컬럼만).
   - `ReportExport`: [엑셀 다운로드] → `toWorkbook` → `downloadBinary('sellerdesk-weekly-<week.start>.xlsx', …)`. 처리 중 버튼 비활성.
   - Markdown 영역: 읽기 전용 `textarea`(`toMarkdown` 결과) + [복사]. `navigator.clipboard.writeText` 성공 시 "복사했습니다", 실패하면 textarea 내용을 선택하고 "Ctrl+C로 복사하세요".
   - step 9에서 ①과 ② 사이에 AI 코멘트 영역이 들어간다. 이 step에서는 `comment` 없이 내보낸다.

**테스트**: `toMarkdown`의 첫 줄 형식·표 없음·`comment` 유무, `toWorkbook` 위 항목, `ReportView`의 빈 상태와 구역 순서, 복사 성공·실패 문구(`navigator.clipboard` mock).

## Acceptance Criteria

```bash
npm run lint
npm run build
npm run test
```

## 검증 절차

1. 위 AC 커맨드를 실행한다. `npm run dev`처럼 끝나지 않는 명령은 실행하지 않는다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`lib/report/*`는 react·next를 import하지 않는다)
   - ADR 기술 스택을 벗어나지 않았는가?
   - CLAUDE.md CRITICAL 규칙을 위반하지 않았는가?
3. 결과에 따라 `phases/0-mvp/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- AI 호출, API 라우트, `.md` 파일 다운로드, PDF 내보내기를 만들지 마라. 이유: AI는 step 9, 나머지는 범위 밖이다.
- `exceljs`를 파일 맨 위에서 정적으로 import하지 마라. 이유: 큰 라이브러리라 첫 화면 로딩이 느려진다.
- 리포트 화면에서 수치를 다시 계산하지 마라. 이유: 수치는 `model.report`에서만 가져온다.
- 기존 테스트를 깨뜨리지 마라
