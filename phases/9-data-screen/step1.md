# Step 1: upload-panel

데이터 화면 맨 위의 업로드 영역과 결과 카드를 `UploadPanel` 컴포넌트로 만든다. 페이지(`/data`)에 붙이는 것은 step 4다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/PRD.md`의 "핵심 기능" 4, "F4 업로드", "상태별 화면"(인식 실패 파일, 오류 행) 절
- `/docs/UX_GUIDE.md`의 "데이터 화면 (4순위)", "피드백", "문구", "접근성" 절
- `/docs/DESIGN.md`의 "버튼", "업로드", "배지" 절
- `/docs/BROWSER_TESTING.md`의 S7, S8, S9-1·5
- `/src/components/DataProvider.tsx` (이전 step: `upload(files)`가 `ImportResult[]`를 돌려준다)
- `/src/lib/import/read.ts` (`FILE_ERRORS`), `/src/lib/import/schema.ts` (`FILE_KIND_LABELS`)
- `/src/lib/metrics/coverage.ts` (`coverageOf`), `/src/lib/format.ts` (`formatInt`, `DASH`)
- `/src/components/Badge.tsx`, `/src/components/ExcelDownloadButton.tsx`(진행 중 표시와 `role` 사용 예)
- `/src/app/page.test.tsx` (`useData` mock 방식)

## 작업

테스트를 먼저 쓴 뒤 구현한다.

### 1. `UploadPanel` (`src/components/UploadPanel.tsx`)

```tsx
export function UploadPanel(): JSX.Element
```

`useData()`에서 `upload`, `dataset`, `model`을 쓴다.

**업로드 영역**
- `rounded-md border border-dashed border-neutral-300 p-5`. 파일을 끌어 영역 위에 올리는 동안 `border-blue-700 bg-blue-50`.
- 안에 보조 색(`text-sm text-neutral-500`) 두 줄:
  - `표준 양식 CSV를 여러 개 한 번에 올릴 수 있습니다. 개요를 계산하려면 상품 마스터와 아마존 판매·광고가 필요합니다. 빈 양식은 아래 보유 데이터 표에서 받습니다.`
  - `같은 종류를 다시 올리면 그 종류는 통째로 바뀝니다. 최근 4주 이상이 담긴 파일을 올려 주세요.`
- [파일 선택]: DESIGN의 Primary 버튼. 누르면 숨긴 `<input type="file" multiple accept=".csv,text/csv">`를 연다. 끌어 놓기로도 올린다(`dragover`에서 기본 동작을 막는다).
- 읽는 동안: 버튼을 비활성으로 하고 글자를 `읽는 중…`으로 바꾼다. `role="status"`로 `읽는 중…`을 알린다. 이때 끌어 놓은 파일과 다시 고른 파일은 무시한다.
- 파일 선택 뒤 같은 파일을 다시 고를 수 있게 input의 값을 비운다.

**요약 줄** (결과 카드 위, 한 번이라도 올린 뒤에만)
- 반영된 파일(`file_error === null`)이 하나 이상: `n개 파일을 반영했습니다 · 기준일 2026-11-29`(기준일은 `model.base_date`, 없으면 `—`)와 오른쪽에 `개요에서 확인 →`(`next/link`, `/`, Text 버튼 `text-sm text-blue-700 hover:underline`). `role="status"`.
- 반영된 파일이 없으면 `반영한 파일이 없습니다`만. `role="alert"`.
- 반영된 파일이 있고 `dataset.products`가 비어 있으면 요약 줄 아래에 `마진 계산에는 상품 마스터가 필요합니다`(`text-sm text-orange-700`).

**결과 카드** (`files` 순서대로)
- 그리드: `grid gap-4 grid-cols-[repeat(auto-fill,minmax(260px,1fr))]`.
- 카드: `rounded-md border border-neutral-200 bg-white p-4`, 반영 안 됨이면 테두리 `border-red-200`.
- 첫 줄: 파일 이름(길면 말줄임, `title`로 전체 이름) + 배지. 반영됨 → `Badge tone="positive"` `반영됨`, 반영 안 됨 → `Badge tone="negative"` `반영 안 됨`.
- 종류: `FILE_KIND_LABELS[kind]`, `kind`가 `null`이면 `종류를 알 수 없음`.
- 반영됨일 때: 기간(`coverageOf(kind, rows)`의 `start ~ end`. 상품 마스터는 기간 줄을 두지 않는다)과 `반영 n행`(`formatInt`).
- 반영 안 됨일 때: 사유(`file_error`, `text-red-700`), 그 아래 `고친 파일만 다시 올리면 됩니다. 다른 종류의 데이터는 그대로입니다.`(보조 색). 사유가 `FILE_ERRORS.unknownKind`이면 그 아래 `빈 양식은 아래 보유 데이터 표에서 받습니다.`도.
- 오류 행이 있으면(반영됨·반영 안 됨 모두) `bg-neutral-50` 상자에 앞에서 20개까지 `n행: <message>`(예: `3행: units_ordered 값이 올바르지 않습니다`. `message`에는 행 번호가 없으니 화면이 붙인다)와, 20개를 넘으면 `외 n건`.
- 사용자 값(파일 이름, 오류 문구)은 텍스트로만 그린다. 같은 이름의 파일이 여러 개일 수 있으니 React key에 순번을 넣는다.

### 2. 테스트 (`src/components/UploadPanel.test.tsx`)

파일 맨 위 `// @vitest-environment jsdom`. `vi.mock('@/components/DataProvider')` 뒤 `useData`가 `upload: vi.fn().mockResolvedValue(결과들)`을 돌려주게 한다. 파일은 `userEvent.upload`로 input에 넣는다(`.xlsx` 같은 확장자는 `userEvent.setup({ applyAccept: false })`).

- 처음: 안내 두 줄과 [파일 선택] 버튼이 있고 요약 줄·결과 카드는 없다
- 두 파일 업로드(둘 다 반영): `upload`가 두 `File`로 한 번 불리고, `2개 파일을 반영했습니다 · 기준일 2026-11-29`, `개요에서 확인 →`의 `href`가 `/`, 카드 2개가 `반영됨`, 판매 카드에 `기간 2026-11-01 ~ 2026-11-29`처럼 기간과 `반영 n행`
- 반영 안 됨 카드: 사유와 `고친 파일만 다시 올리면 됩니다. 다른 종류의 데이터는 그대로입니다.`, 요약 줄 `반영한 파일이 없습니다`(`role="alert"`)
- `unknownKind` 카드에만 `빈 양식은 아래 보유 데이터 표에서 받습니다.`가 카드 안에 있다(업로드 영역 안내와 구분해 카드 안에서 찾는다)
- 오류 25개인 결과: `2행: …`부터 20개만 보이고 `외 5건`
- 읽는 중: `upload`가 끝나지 않은 동안 버튼이 비활성이고 `읽는 중…`이 보인다
- 상품 마스터가 빈 데이터셋에서 반영됨이면 `마진 계산에는 상품 마스터가 필요합니다`, 상품 마스터가 있으면 없음
- 상품 마스터 카드에는 기간 줄이 없다
- 기준일이 `null`이면 요약 줄에 `기준일 —`

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·새 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/components/`에 파일 추가)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (계산은 `lib` 함수로, 사용자 값은 텍스트로만, `dangerouslySetInnerHTML` 없음)
3. 결과에 따라 `phases/9-data-screen/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 컴포넌트에서 기간이나 반영 여부를 따로 계산하지 마라. 기간은 `coverageOf`, 반영 여부는 `file_error === null`로만 판단한다. 이유: 보유 데이터 현황 표와 숫자가 어긋나지 않게 한다.
- 오류 행을 20개보다 많이 그리지 마라. 이유: UX_GUIDE 점진적 공개(최대 20개 + "외 n건").
- 확인 창(`window.confirm`)이나 모달을 쓰지 마라. 이유: 업로드는 바로 반영한다(UX_GUIDE 단계 전환 규칙 6).
- 이 step에서 `/data` 페이지, 사이드바 메뉴, 보유 데이터 표, 설정을 만들지 마라. 이유: 다음 step들의 범위다.
- `src/lib/`의 함수 동작을 바꾸지 마라.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 이 브랜치에서 고쳤고, 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
