# Step 0: markdown-lib

주간 리포트를 메신저에 붙여 넣을 글로 만드는 `toMarkdown`을 `lib/report`에 만든다. 화면은 step 1에서 붙인다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "메신저용 글 (`toMarkdown`, 6순위)" 절 — 이 step의 형식 기준이다
- `/docs/DATA_SPEC.md`의 "계산 규칙" 표의 "리포트 결론", "3줄 요약", "경고 (`warnings`)" 행
- `/docs/ARCHITECTURE.md`의 "모듈 경계"(`lib/report`)와 "테스트" 표의 "메신저용 글" 행
- `/src/types/index.ts` (`WeeklyReport`, `DecisionItem`, `Kpis`, `KpiChange`)
- `/src/lib/metrics/summary.ts` (`summaryLines`, `reportHeadline`)
- `/src/lib/report/decisions.ts` (`decisionItems`)
- `/src/lib/report/workbook.ts`와 테스트 (요약 시트의 같은 내용, 구분 라벨, 테스트에서 샘플 리포트를 만드는 방법)
- `/src/lib/format.ts` (`formatKrw`, `formatPercent`, `formatChangeArrow`, `formatWeek`)

## 작업

테스트(`src/lib/report/markdown.test.ts`)를 먼저 쓴 뒤 구현한다.

### `src/lib/report/markdown.ts`

```ts
export function toMarkdown(report: WeeklyReport, warnings: readonly string[], comment?: string): string
```

DATA_SPEC "메신저용 글" 절의 형식을 그대로 따른다. 요약:

1. 1행 `report.headline`, 2행 `SellerDesk 주간 리포트 · ${formatWeek(report.week)}`.
2. `[3줄 요약]` + `summaryLines(report)`의 각 줄 앞에 `- `.
3. `[결정할 일 n건]` + `decisionItems(report)`의 각 항목 `- <구분> · <상품명>(<SKU>): <text>`. 구분은 `reorder` 발주, `ad_cut` 광고 축소, `overdue` 쿠팡 미납. 상품명이 `null`이면 `- <구분> · <SKU>: <text>`. 0건이면 제목 `[결정할 일]`과 `- 없음`.
4. `[KPI (전주 대비)]` + 매출(`revenue_krw`), 순이익(환불 제외)(`profit_krw`), 마진율(`margin`), 광고비(`ad_spend_krw`) 순으로 `- <지표> <값> (<증감>)`.
   - 값: 금액은 `formatKrw`, 마진율은 `formatPercent`.
   - 증감: `formatChangeArrow(change.revenue_krw)?.text`처럼 글자만 쓴다(마진율은 `{ points: true }`로 `change.margin_pp`, 광고비는 `{ invert: true }`). `report.previous === null`이면 네 줄 모두 `(전주 데이터 없음)`. 전주는 있지만 그 지표의 증감이 `null`이면 `(—)`.
5. 코멘트: `comment`가 있고 `trim()` 뒤 비어 있지 않으면 `[AI 코멘트 (AI 생성 · 수치는 위 목록 기준)]`과 `trim()`한 코멘트. 아니면 절을 뺀다.
6. 경고: `warnings`가 있으면 `[확인이 필요한 데이터]` + 각 문장 앞에 `- `. 비면 절을 뺀다.
7. 1·2행은 붙여 쓰고, 그 뒤 절마다 앞에 빈 줄 하나를 둔다. 줄바꿈은 `\n`이고 마지막 줄 뒤에는 줄바꿈이 없다.

### 테스트

- 샘플 리포트(`computeDashboard(generateSample(), DEFAULT_SETTINGS).report`)로:
  - 첫 줄이 `report.headline`과 같다. 2행이 `SellerDesk 주간 리포트 · 11/23~11/29`다.
  - 절 제목이 `[3줄 요약]`, `[결정할 일 3건]`, `[KPI (전주 대비)]` 순서로 나온다. 경고가 비면 `[확인이 필요한 데이터]`가 없다.
  - 3줄 요약 세 줄이 `summaryLines(report)`와 같은 문장이다.
  - 결정할 일 줄이 `decisionItems(report)`와 같은 순서·글이다.
  - KPI 매출 줄이 `- 매출 ${formatKrw(report.current.revenue_krw)} (▲ …)` 꼴이다(실제 값은 샘플에서 계산해 비교한다).
  - 글 전체에 `#`, `**`, `|`가 없다. `\r`이 없고 끝이 `\n`이 아니다. 빈 줄이 두 번 이어지지 않는다.
- 경계:
  - 결정할 일 0건(`reorder`, `ad_loss`, `overdue`를 빈 배열로 바꾼 리포트) → `[결정할 일]` 다음 줄 `- 없음`.
  - `previous: null, change: null` → KPI 네 줄 모두 `(전주 데이터 없음)`.
  - 전주는 있지만 `change.profit_krw: null` → 순이익 줄만 `(—)`.
  - 상품명이 `null`인 결정할 일 → `- 발주 · <SKU>: …`.
  - 경고 두 개 → 마지막 절이 `[확인이 필요한 데이터]`이고 두 줄.
  - 코멘트 `'  좋은 주였습니다.  '` → KPI 절 뒤, 경고 절 앞에 `[AI 코멘트 (AI 생성 · 수치는 위 목록 기준)]`과 `좋은 주였습니다.`. 코멘트 `'   '`이나 `undefined` → 그 절이 없다.

## Acceptance Criteria

```bash
npm run lint    # ESLint 에러 없음
npm run build   # 컴파일 에러 없음
npm run test    # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/lib/report/`)
   - ADR 기술 스택을 벗어나지 않았는가? (새 의존성 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib/**`에서 react·next import 금지, 숫자 글자는 `lib/format` 함수로만)
3. 결과에 따라 `phases/11-messenger-import/index.json`의 step 0을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 숫자·날짜를 직접 포맷하지 마라(`toLocaleString`, 템플릿으로 `%` 붙이기 등). `lib/format`의 함수를 쓴다. 이유: 화면·엑셀과 같은 글자여야 한다.
- 결론·3줄 요약·결정할 일 문장을 새로 만들지 마라. `report.headline`, `summaryLines`, `decisionItems`를 그대로 쓴다. 이유: 화면·엑셀과 같은 문장이어야 한다.
- SKU 상세를 넣지 마라. 이유: 메신저 글이 길어진다. 엑셀에 있다.
- `toWorkbook`과 화면 코드는 바꾸지 마라. 이유: 이 step은 `lib`만 다룬다. 화면은 step 1이다.
- 기존 테스트를 깨뜨리지 마라.
