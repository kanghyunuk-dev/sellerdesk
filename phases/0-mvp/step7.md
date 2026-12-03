# Step 7: data-page

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/CLAUDE.md`
- `/docs/PRD.md` (화면 `/data`, F2·F5·F6, 상태별 화면)
- `/docs/DATA_SPEC.md` (표준 양식, 입력 검증, 설정 범위)
- `/docs/UI_GUIDE.md`
- `/docs/ARCHITECTURE.md`
- 이전 산출물: `/src/providers/DataProvider.tsx`(`upload`, `updateSettings`, `reset`, `mode`), `/src/lib/import/columns.ts`(`FILE_KINDS`, `KIND_LABELS`), `/src/lib/import/apply.ts`(`dateRangeOf`), `/src/lib/sample/generate.ts`·`csv.ts`(`toCsv`, `templateCsv`), `/src/components/*`(기존 표·배지 스타일)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

데이터 화면(`/data`)을 만든다. 컴포넌트와 헬퍼는 테스트를 먼저 쓴다(`// @vitest-environment jsdom`).

1. **`src/components/download.ts`**
   - `downloadText(fileName, text)`: 앞에 BOM(`﻿`)을 붙여 `text/csv;charset=utf-8` Blob으로 내려받는다(엑셀에서 한글이 깨지지 않게).
   - `downloadBinary(fileName, data: ArrayBuffer, mime)`.
   - 둘 다 `URL.createObjectURL` → 임시 `<a download>` 클릭 → `URL.revokeObjectURL`. 테스트에서 `URL.createObjectURL`을 mock한다.
2. **`src/components/UploadPanel.tsx`**
   - `<input type="file" multiple accept=".csv,.tsv,.txt">`와 드래그 앤 드롭 영역. 안내: "최근 4주 이상이 들어간 리포트를 올리세요 · CSV(UTF-8 또는 EUC-KR), 파일당 10MB".
   - 파일을 받으면 `upload(files)`를 호출하고, 처리 중에는 "처리 중…", 끝나면 `ImportResultCards`로 결과를 보여 준다.
   - 샘플 모드이면 "올리면 샘플 데이터를 비우고 내 데이터로 바뀝니다"를 함께 보여 준다.
3. **`src/components/ImportResultCards.tsx`** — 파일마다 카드: 파일명, 인식한 종류(`KIND_LABELS`), 반영 행 수, 기간(`dateRangeOf`), `file_error`(빨간색. "빈 양식과 열 이름을 맞춰 주세요"일 때는 빈 양식 다운로드 영역으로 가는 링크), 오류 행 최대 20개 + "외 n건".
   - 결과 중 상품 마스터가 없고 지금 데이터에도 상품 마스터가 없으면 "마진 계산에는 상품 마스터가 필요합니다".
4. **`src/components/CoverageTable.tsx`** — 종류별(`FILE_KINDS` 순서) 행 수와 기간(`model.coverage`). 현재 모드(샘플/내 데이터) 표시.
5. **`src/components/TemplateDownloads.tsx`** — 종류마다 [빈 양식](`templateCsv`), [샘플 CSV](`toCsv(kind, generateSample()[kind])`) 버튼. 파일명 `sellerdesk-<kind>-template.csv`, `sellerdesk-<kind>-sample.csv`. 영역 `id="templates"`.
6. **`src/components/SettingsForm.tsx`** — 환율(원/USD), 안전재고 일수, 목표 보유일. [저장] 시 `updateSettings`가 사유를 돌려주면 입력 옆에 빨간색으로 보여 주고, 통과하면 "저장했습니다". 범위 안내를 입력 아래에 적는다.
7. **`src/components/ResetButton.tsx`** — 내 데이터 모드일 때만 보인다. `window.confirm('저장된 내 데이터를 지우고 샘플로 돌아갈까요?')` → `reset()`.
8. **`src/app/data/page.tsx`** — 순서: 업로드 → 결과 카드 → 보유 데이터 현황 → 빈 양식·샘플 CSV → 설정 → 초기화.

**테스트**: 파일 선택 시 `upload` 호출(`useData` mock), 결과 카드의 오류 20개 제한과 "외 n건", 파일 오류 문구, 설정 검증 실패 문구, 초기화 confirm 취소 시 `reset` 미호출, `downloadText`가 BOM을 붙임.

## Acceptance Criteria

```bash
npm run lint
npm run build
npm run test
```

## 검증 절차

1. 위 AC 커맨드를 실행한다. `npm run dev`처럼 끝나지 않는 명령은 실행하지 않는다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가?
   - ADR 기술 스택을 벗어나지 않았는가?
   - CLAUDE.md CRITICAL 규칙을 위반하지 않았는가? (파일 이름·오류 문구 등 사용자 값은 텍스트로만 렌더링)
3. 결과에 따라 `phases/0-mvp/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 업로드 후 [적용] 버튼 같은 2단계 확인, 종류를 직접 고르는 UI, 업로드 진행률 표시를 만들지 마라. 이유: 정상 행은 바로 반영하는 것으로 정했다(PRD F2).
- 파일을 서버로 보내지 마라. 이유: 원본 데이터는 브라우저 밖으로 나가지 않는다(ADR-002).
- `lib/import`를 우회해 컴포넌트에서 CSV를 직접 파싱하지 마라. 이유: 검증 규칙이 한 곳에 있어야 한다.
- 기존 테스트를 깨뜨리지 마라
