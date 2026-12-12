# Step 0: report-lib

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/AGENTS.md` (`src/lib/**`에서 react·next import 금지)
- `/docs/ARCHITECTURE.md` (모듈 경계의 `lib/report`: `toWorkbook(report, comment?): Promise<ArrayBuffer>`)
- `/docs/DATA_SPEC.md` (계산 규칙의 **리포트 결론**, **결정할 일 문구**, **전주 대비**)
- `/docs/PRD.md` (F3 주간 리포트: 결론은 엑셀 요약 시트와 같은 문장)
- `/docs/ADR.md` (ADR-012: 엑셀에는 수식 셀을 쓰지 않는다, 의존성의 `exceljs`는 동적 import)
- `/src/types/index.ts` (`WeeklyReport`, `SkuRow`, `ReorderRow`, `OverdueRow`)
- `/src/lib/metrics/summary.ts` (`summaryLines`), `/src/lib/metrics/dashboard.ts` (`href` 형식), `/src/lib/format.ts`
- `/src/lib/sample/generate.ts`, `/src/lib/metrics/settings.ts` (테스트에서 실제 리포트를 만든다)

이전 phase에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

테스트를 먼저 쓰고(node 환경) 구현한다.

### 1. 타입 추가 — `src/types/index.ts`

```ts
export type DecisionKind = 'reorder' | 'ad_cut' | 'overdue';
export interface DecisionItem { kind: DecisionKind; sku: string; name: string | null; text: string; href: string }
```

### 2. `src/lib/report/decisions.ts` (+ `decisions.test.ts`)

```ts
export function decisionItems(report: WeeklyReport): DecisionItem[];
```

순서: `report.reorder` → `report.ad_loss` → `report.overdue` (각 배열의 순서 유지). 문구는 DATA_SPEC과 같다.

- 발주(`reorder`): 앞부분 = `suggested_qty`가 있으면 `${formatInt(suggested_qty)}개 발주`, 없으면 `발주 수량 계산 불가`. 뒷부분 = 품절이면 `품절`, 아니면 `소진 예상 ${formatDays(days_of_cover)} < 기준 ${formatDays(threshold_days)}`. `text = 앞부분 + ' — ' + 뒷부분`. `href = /inventory#sku-${encodeURIComponent(sku)}`
  - 예: `550개 발주 — 소진 예상 24일 < 기준 54일`, `550개 발주 — 품절`, `발주 수량 계산 불가 — 품절`
- 광고 축소(`ad_cut`): `acos`가 있으면 `광고 축소 검토 — ACoS ${formatPercent(acos)} > 손익분기 ${formatPercent(break_even_acos)}, 지난주 광고비 ${formatKrw(ad_spend_krw)}`, `acos`가 `null`이면 `광고 축소 검토 — 광고 매출 없이 광고비 지출, 지난주 광고비 ${formatKrw(ad_spend_krw)}`. `href = /sku#sku-${encodeURIComponent(sku)}`
- 쿠팡 미납(`overdue`): `${po_id} 미입고 ${formatInt(shortfall_qty)}개, ${days_overdue}일 지연 — 쿠팡에 입고 일정 확인`. `href = /inventory#po-${encodeURIComponent(po_id)}`

### 3. `src/lib/report/workbook.ts` (+ `workbook.test.ts`)

```ts
export function toWorkbook(report: WeeklyReport, comment?: string | null): Promise<ArrayBuffer>;
```

- `exceljs`는 함수 안에서 `await import('exceljs')`로 불러온다(모듈의 `default`가 있으면 그것을 쓴다). 이유: 엑셀 라이브러리가 첫 화면 번들에 들어가지 않게 한다.
- 시트 4개를 이 순서로 만든다. 문장은 `summaryLines(report)`, `report.headline`, `decisionItems(report)`를 그대로 쓴다(새로 만들지 않는다).
  1. `요약`: A1 `SellerDesk 주간 리포트` / `기간` | `${week.start} ~ ${week.end}` / 빈 줄 / `결론` | headline / 빈 줄 / `3줄 요약` / `1`·`2`·`3` | 각 줄. `comment`가 있으면 빈 줄 / `AI 코멘트 (AI 생성 · 수치는 표 기준)` / comment.
  2. `결정할 일`: 머리 `구분 | SKU | 상품명 | 내용`, 행마다 구분(`발주`·`광고 축소`·`쿠팡 미납`), SKU, 상품명(`null`이면 빈 칸), `text`.
  3. `KPI`: 머리 `지표 | 지난주 | 전주 | 증감`, 행 `매출(원)`, `순이익(원, 환불 제외)`, `마진율`, `광고비(원)`.
     - 지난주·전주는 숫자 셀(원은 `#,##0`, 마진율은 `0.0%` 서식). `previous`가 `null`이면 전주 칸에 `전주 데이터 없음`. 값이 `null`이면 빈 칸.
     - 증감은 `formatChangeRate`(마진율은 `formatPointChange`) 문자열. `change`가 `null`이면 `—`.
  4. `SKU 상세`: 머리 `SKU | 상품명 | 아마존 매출(원) | 쿠팡 매출(원) | 순이익(원) | 마진율 | 광고비(원) | ACoS | 손익분기 ACoS | 광고 상태`. 숫자 셀(원 `#,##0`, 비율 `0.0%`), `null`은 빈 칸. 광고 상태는 `광고 손실`·`정상`·`광고 없음`, `null`이면 빈 칸.
- 셀 값은 숫자 또는 문자열만 넣는다. 수식(`{ formula }`)을 쓰지 않는다. 열 너비는 읽기 좋게 정한다.
- `workbook.xlsx.writeBuffer()` 결과를 `ArrayBuffer`로 바꿔 돌려준다(Node의 `Buffer`면 해당 구간을 잘라 `ArrayBuffer`로).

### 테스트 (반드시 포함)

- decisions: 발주 문구 세 가지(위험, 품절, 수량 `null`), 광고 축소 두 가지(`acos` 있음·`null`), 미납 문구, 순서, `href` 인코딩(SKU `A/1` → `%2F`)
- workbook: `computeDashboard(generateSample(), DEFAULT_SETTINGS).report`로 만든 버퍼를 `exceljs`로 다시 읽어서
  - 시트 이름이 순서대로 `요약`, `결정할 일`, `KPI`, `SKU 상세`
  - `요약`에 headline과 3줄 요약 문장이 있음, `comment`를 주면 코멘트 문장이 있고 안 주면 없음
  - `결정할 일` 데이터 행 3개, `SKU 상세` 데이터 행 12개, `KPI`의 지난주 매출 셀이 `report.current.revenue_krw`와 같은 숫자
  - 모든 시트의 모든 셀에 수식이 없음
  - `previous`가 `null`인 리포트면 전주 칸이 `전주 데이터 없음`

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # decisions·workbook 테스트 포함 전체 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/lib/report/`)
   - ADR 기술 스택을 벗어나지 않았는가? (`exceljs`만, 동적 import)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (lib에 react·next 없음)
3. 결과에 따라 `phases/4-weekly-report/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"` (내보낸 함수와 타입 이름 포함)
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 엑셀에 수식 셀을 넣지 마라. 이유: ADR-012.
- `exceljs`를 파일 맨 위에서 정적으로 import하지 마라. 이유: ADR 의존성 목록이 동적 import를 정했다.
- `toMarkdown`(메신저용 글, 6순위), `toAiInput`(AI 코멘트, 5순위)을 만들지 마라. 이유: 그 순위의 phase에서 테스트와 함께 만든다.
- 3줄 요약·결론 문장을 이 모듈에서 새로 만들지 마라. 이유: 화면과 엑셀이 같은 문장이어야 한다(PRD F3). `summaryLines`와 `report.headline`을 쓴다.
- `src/lib/metrics/`의 동작을 바꾸지 마라. 이유: 이전 phase에서 테스트로 고정했다.
- 기존 테스트를 깨뜨리지 마라
