# 아키텍처

## 디렉토리 구조
```
src/
├── app/                              # 페이지 / 개요, /sku SKU 성과, /inventory 재고·발주, /report 주간 리포트, /data 데이터. layout.tsx, error.tsx, globals.css
│   └── api/report/comment/route.ts   # 유일한 서버 API: 집계 수치 → Gemini AI 코멘트
├── components/                       # UI 컴포넌트: 표, KPI 카드, 차트, 안내 카드, 용어 툴팁, 다운로드 헬퍼
│   └── DataProvider.tsx              # 유일한 React 상태. useData()
├── types/index.ts                    # 모든 도메인 타입
├── lib/                              # 순수 TypeScript. react·next import 금지 (ESLint)
│   ├── import/                       # CSV 읽기와 검증: columns, decode, parse, values, detect, importFile, apply
│   ├── metrics/                      # 마진·광고·발주 계산: period, fx, settings, profit, ads, inventory, coupang, actions, dashboard
│   ├── report/                       # 주간 리포트, 엑셀, 메신저용 글: weekly, markdown, workbook, aiInput
│   ├── sample/                       # 가상 브랜드 샘플: generate(시드 고정), csv(toCsv, templateCsv)
│   ├── store.ts                      # 브라우저 저장: load / save / clear (idb-keyval)
│   └── format.ts                     # 금액·비율 표시. 계산할 수 없는 값(null)은 "—"
└── services/gemini.ts                # 외부 API 래퍼. server-only
```
- 테스트는 대상 파일과 같은 폴더에 `<이름>.test.ts(x)`로 둔다. import 별칭은 `@/` → `src/`.
- 파일 하나에 모듈 하나. 위 목록에 없는 폴더(`hooks/`, `utils/`, `providers/` 등)를 만들지 않는다.

## 패턴
| 규칙 | 강제 방법 |
|---|---|
| `src/lib/**`는 react·next를 import하지 않는다 | ESLint `no-restricted-imports` |
| 계산은 `lib`의 순수 함수에서만 한다. 페이지·컴포넌트는 `useData().model`을 그리기만 해서 화면마다 숫자가 어긋나지 않게 한다 | CLAUDE.md |
| `src/services/**`는 `import 'server-only'`로 시작하고 `src/app/api/**`에서만 import한다 | 클라이언트에서 import하면 빌드 실패 |
| API 키는 서버 환경변수(`GEMINI_API_KEY`, `GEMINI_MODEL`)에만 둔다. `NEXT_PUBLIC_`를 붙이지 않고, 요청 시점에 읽어서 키가 없어도 build와 test가 통과한다 | CLAUDE.md |
| React 상태는 `DataProvider` 하나. 브라우저 저장은 `lib/store.ts`만(예외: 안내 카드 닫힘 여부는 localStorage) | 폴더 구조 |
| 데이터가 브라우저에 있으므로 페이지와 화면 컴포넌트는 `'use client'`. `layout.tsx`만 서버 컴포넌트로 `DataProvider`를 감싼다 | — |

## 타입 (`src/types/index.ts`)
- 이름 규칙: 타입의 필드는 snake_case, 함수와 변수는 camelCase.
- `FileKind = 'products' | 'amazon_sales' | 'amazon_ads' | 'amazon_settlement' | 'inventory' | 'coupang_po'`
- 레코드 `Product`, `AmazonSale`, `AmazonAd`, `SettlementLine`, `InventorySnapshot`, `CoupangPO`: 필드명은 DATA_SPEC 양식의 컬럼명과 같다. 선택 컬럼(`?`)은 `T | null`.
- `Dataset = { [K in FileKind]: 레코드[] }` (예: `dataset.amazon_sales`)
- `Settings { fx_krw_per_usd; safety_days; target_days }`, `Period = 'last_week' | 'last_4_weeks' | 'all'`, `DateRange { start; end }`(양 끝 포함)
- `ImportResult { file_name; kind: FileKind | null; rows: 레코드[]; errors: { row: number; message: string }[]; file_error: string | null }`
- `SkuRow { sku; name; amazon_units; amazon_sales_usd; amazon_revenue_krw; coupang_revenue_krw; revenue_krw; fee_source: 'actual'|'estimated'|null; ad_spend_usd; ad_sales_usd; profit_krw; margin; acos; break_even_acos; ad_status: 'none'|'ok'|'loss'|'no_ad_sales'|'pre_ad_loss'|null }` (계산 불가 값은 `null`)
- `ReorderRow { sku; name; stock; daily_demand; days_of_cover; lead_time_days; threshold_days; suggested_qty; status: 'stockout'|'risk'|'ok'|'no_demand' }`
- `OverdueRow { po_id; sku; name; expected_date; confirmed_qty; received_qty; shortfall_qty; days_overdue }`
- `SettlementSummaryRow { settlement_id; start; end; sales_usd; fees_usd; refund_usd; other_usd; total_usd }`
- `ActionItem { kind: 'stockout'|'stockout_risk'|'ad_loss'|'coupang_overdue'; sku; title; detail; href }`
- `Kpis { revenue_krw; profit_krw; margin; ad_spend_krw }`
- `WeeklyReport { week; prev_week; current: Kpis; previous: Kpis | null; reorder: ReorderRow[]; ad_loss: SkuRow[]; overdue: OverdueRow[]; sku_rows: SkuRow[] }`
- `DashboardModel { base_date; range; report: WeeklyReport | null; summary: string[]; trend: { week_start; revenue_krw; profit_krw }[]; sku_rows; settlement; reorder; overdue; actions; warnings: string[]; coverage: Record<FileKind, { rows; start; end }> }`
- `AiInput { week; current; previous; reorder: { sku; days_of_cover; lead_time_days; suggested_qty }[]; ad_loss: { sku; acos; break_even_acos; ad_spend_usd }[]; overdue: { sku; shortfall_qty; days_overdue }[] }` (목록은 각 최대 10개, 상품명 없음)

## 모듈 시그니처
- **lib/import** (예외를 던지지 않는다)
  - `columns`: `COLUMNS: Record<FileKind, ColumnSpec[]>`, `ColumnSpec { name; type: 'text'|'int'|'money'|'rate'|'date'|'enum'; required: boolean; values?: string[]; allow_negative?: boolean }`, `FILE_KINDS: FileKind[]`(표시 순서), `KIND_LABELS: Record<FileKind, string>`
  - `decode`: `decodeText(bytes: Uint8Array): string` / `parse`: `parseTable(text): { headers: string[]; rows: string[][] }`
  - `values`: `parseValue(spec, raw: string): { ok: true; value } | { ok: false }` / `detect`: `detectKind(headers): FileKind | null`
  - `importFile`: `importFile(file: { name: string; bytes: Uint8Array }): ImportResult`
  - `apply`: `emptyDataset(): Dataset`, `applyImport(base: Dataset | null, results: ImportResult[]): Dataset`, `dateRangeOf(kind, rows): DateRange | null`(그 종류의 첫 날짜 컬럼 기준)
- **lib/metrics** (순수 함수, 0으로 나누면 `null`)
  - `period`: `isValidDate`, `addDays`, `diffDays(a, b)`(b − a 일수), `dayOfWeek`(월=0…일=6), `weekStart`, `baseDate(ds): string | null`, `lastCompletedWeek(base): DateRange`, `previousWeek(r)`, `periodRange(period, ds): DateRange | null`, `inRange(date, r)`
  - `fx`: `toKrw(usd, fxKrwPerUsd): number` / `settings`: `DEFAULT_SETTINGS`, `SETTINGS_LIMITS`, `validateSettings(s): string | null`
  - `profit`: `feeRates(settlement): Map<string, number>`, `skuProfit(ds, settings, range): Map<string, …>`, `skuRows(ds, settings, range): SkuRow[]`(광고 지표 포함, 매출 큰 순), `settlementSummary(settlement): SettlementSummaryRow[]`
  - `ads`: `adMetrics(ds, range): Map<string, …>`, `adStatus(…): SkuRow['ad_status']` (`profit`이 `ads`를 쓴다. 반대 방향 import 금지)
  - `inventory`: `dailyDemand(ds, base)`, `currentStock(ds)`, `reorderSuggestions(ds, settings, base): ReorderRow[]`
  - `coupang`: `overduePOs(ds, base): OverdueRow[]` / `actions`: `buildActionItems(reorder, skuRows, overdue): ActionItem[]`
  - `dashboard`: `computeDashboard(ds, settings, period): DashboardModel` — **화면이 부르는 유일한 계산 진입점**
- **lib/report**: `buildWeeklyReport(ds, settings): WeeklyReport | null`, `ruleSummary(report): string[]`(3줄), `toMarkdown(report, comment?)`, `toWorkbook(report, comment?): Promise<ArrayBuffer>`, `toAiInput(report): AiInput`
- **lib/sample**: `SAMPLE_END_DATE`, `SAMPLE_SCENARIO`, `generateSample(seed?): Dataset`, `toCsv(kind, rows): string`, `templateCsv(kind): string`
- **lib/store**: `load(): Promise<{ dataset; settings } | null>`, `save(dataset, settings): Promise<boolean>`, `clear(): Promise<void>`. 레코드 `{ v: 1, dataset, settings }`, `v`가 다르거나 모양이 틀리면 `null`. 모든 작업은 try/catch(예외를 던지지 않는다)
- **lib/format**: `formatKrw`, `formatUsd`, `formatPct`, `formatDays`, `formatQty`, `formatDelta`(변화율), `formatPpDelta`(비율 차이 %p) (`null` → "—")
- **components/DataProvider**: `useData() → { ready, mode: 'sample'|'user', dataset, settings, period, model, setPeriod, upload(files: File[]): Promise<ImportResult[]>, updateSettings(s): string | null, reset(), storageError, aiComment, setAiComment }`
- **services/gemini**: `summarize(input: AiInput, opts: { apiKey; model; timeoutMs }): Promise<string>`
- **route** `POST /api/report/comment`: 본문 `AiInput` → zod `.strict()`·길이 상한 검증 실패 시 400 `{ error: 'invalid_input' }` / 키 없음·AI 실패·15초 초과 시 502 `{ error: 'ai_unavailable' }`(상세 없음) / 성공 시 200 `{ comment }`. 환경변수는 요청 시점에 읽는다.

## 데이터 흐름
```
시작:   load() ─ 있음 → 내 데이터 모드 / 없음 → generateSample() 샘플 모드(저장 안 함)
        → computeDashboard(dataset, settings, period) → model → 페이지가 그림
업로드: File[] → importFile()×n → applyImport(샘플 모드면 null, 아니면 dataset) → save() → 결과 카드
리포트: model.report → ruleSummary → [엑셀 다운로드] toWorkbook
        → [AI 코멘트 생성] toAiInput → POST /api/report/comment → Gemini
        → aiComment = { input_json, comment } (세션 상태) → toMarkdown / toWorkbook에 포함
```
- 올린 원본 데이터는 서버로 보내지 않는다. 서버로 가는 것은 `toAiInput`의 집계 수치뿐이다.
- AI 코멘트는 `input_json === JSON.stringify(toAiInput(현재 report))`일 때만 보여 주고 내보낸다.

## 상태 관리
- 앱 상태는 `DataProvider` 하나에 둔다: 데이터, 설정, 기간, 계산 결과(`model`), AI 코멘트.
- 데이터, 설정, 기간이 바뀌면 `computeDashboard`로 `model`을 다시 만든다.
- 브라우저 저장은 `lib/store.ts` 한 곳에서만 한다. 저장에 실패하면 `storageError`로 한 번 알리고, 메모리의 데이터로 계속 쓴다.

## 오류 처리
| 상황 | 처리 |
|---|---|
| 가져오기 | 파일 오류는 `file_error`, 행 오류는 `{ row, message }`(행 번호는 헤더를 1행으로 센 엑셀 행 번호). 파일 하나가 실패해도 나머지는 반영 |
| 계산 불가 | `null` → 화면 "—". 원인은 `model.warnings` |
| 저장 실패 | `storageError`로 한 번만 알림. 메모리 데이터는 계속 사용 |
| 예상 못 한 오류 | `app/error.tsx`: [다시 시도], [저장 데이터 지우기](`clear()` 후 새로고침) |
| AI | 15초 타임아웃, 실패 안내와 [다시 시도] |

## 보안
- API 키는 서버 환경변수에만 둔다. `NEXT_PUBLIC_` 금지, `services`는 `server-only`.
- 원본 데이터는 서버로 보내지 않는다. AI에는 `toAiInput`의 결과만 보낸다.
- 사용자 값과 AI 출력은 React 텍스트로만 렌더링한다. 엑셀에는 문자열·숫자 셀만 쓴다(수식 금지).

## 테스트
| 대상 | 방법 |
|---|---|
| `lib/**` | Vitest node 환경. 손으로 계산한 수치를 fixture로 쓴다(DATA_SPEC 예시) |
| 가져오기 | EUC-KR 바이트를 테스트 안에 직접 적는다(`'상품'` = `0xBB 0xF3 0xC7 0xB0`). 샘플 CSV 왕복(`toCsv` → `importFile`) 오류 0건 |
| 샘플 시나리오 | `computeDashboard(generateSample())`에 광고 손실·품절 위험·쿠팡 미납이 각 1건 이상 |
| 컴포넌트·Provider | 파일 맨 위 `// @vitest-environment jsdom`, Testing Library로 렌더링·빈 상태·상호작용 확인. `idb-keyval`은 mock |
| 라우트·services | `vi.mock('server-only', () => ({}))`, `@/services/gemini`를 mock해 200·400·502 확인 |
