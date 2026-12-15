# 아키텍처

## 디렉토리 구조
```
src/
├── app/                              # 페이지 / 개요, /sku SKU 성과, /inventory 재고·발주, /report 주간 리포트, /data 데이터. layout.tsx, error.tsx, global-error.tsx, globals.css, icon.svg(탭 아이콘)
│   └── api/report/comment/route.ts   # 유일한 서버 API: 집계 수치 → Gemini AI 코멘트
├── components/                       # UI 컴포넌트: 표, KPI 카드, 용어 툴팁 등
│   └── DataProvider.tsx              # 유일한 React 상태. useData()
├── types/index.ts                    # 모든 도메인 타입
├── lib/                              # 순수 TypeScript. react·next import 금지 (ESLint)
│   ├── import/                       # CSV 읽기와 검증
│   ├── metrics/                      # 마진·광고·발주 계산. 날짜 헬퍼는 period.ts, 환산은 fx.ts의 toKrw
│   ├── report/                       # 주간 리포트, 엑셀, 메신저용 글, AI 입력
│   ├── sample/                       # 가상 브랜드 샘플과 빈 양식 CSV
│   ├── store.ts                      # 브라우저 저장 (idb-keyval)
│   └── format.ts                     # 금액·비율 표시. 계산할 수 없는 값(null)은 "—"
└── services/gemini.ts                # 외부 API 래퍼. server-only
```
- 테스트는 대상 파일과 같은 폴더에 `<이름>.test.ts(x)`로 둔다. import 별칭은 `@/` → `src/`.
- 위 목록에 없는 폴더(`hooks/`, `utils/`, `providers/` 등)를 만들지 않는다. 폴더 안의 파일 나누기는 구현하면서 정한다.

## 패턴
| 규칙 | 강제 방법 |
|---|---|
| `src/lib/**`는 react·next를 import하지 않는다 | ESLint `no-restricted-imports` |
| 계산은 `lib`의 순수 함수에서만 한다. 페이지·컴포넌트는 `useData().model`을 그리기만 해서 화면마다 숫자가 어긋나지 않게 한다 | AGENTS.md |
| `src/services/**`는 `import 'server-only'`로 시작하고 `src/app/api/**`에서만 import한다 | 클라이언트에서 import하면 빌드 실패 |
| API 키는 서버 환경변수(`GEMINI_API_KEY`, `GEMINI_MODEL`)에만 둔다. `NEXT_PUBLIC_`를 붙이지 않고, 요청 시점에 읽어서 키가 없어도 build와 test가 통과한다. 로컬은 `.env.local`(커밋 안 함), 배포는 Vercel 환경변수(Production·Preview). 저장소 루트의 `.env.example`에 두 이름을 빈 값으로 둔다 | AGENTS.md |
| React 상태는 `DataProvider` 하나, 브라우저 저장은 `lib/store.ts` 하나 | 폴더 구조 |
| 데이터가 브라우저에 있으므로 페이지와 화면 컴포넌트는 `'use client'`. `layout.tsx`만 서버 컴포넌트로 `DataProvider`를 감싼다 | — |

## 타입 (`src/types/index.ts`)
- 이름 규칙: 타입의 필드는 snake_case, 함수와 변수는 camelCase. 계산할 수 없는 값은 `null`.
- 상품 마스터에 없는 SKU의 `name`(`SkuRow`, `ReorderRow`, `OverdueRow`, `ActionItem`, `DecisionItem`)은 `null`이다. 화면은 상품명 자리에 "상품 마스터에 없음"을 쓴다.
- `FileKind = 'products' | 'amazon_sales' | 'amazon_ads' | 'amazon_settlement' | 'inventory' | 'coupang_po'`
- 레코드 `Product`, `AmazonSale`, `AmazonAd`, `SettlementLine`, `InventorySnapshot`, `CoupangPO`: 필드명은 DATA_SPEC 양식의 컬럼명과 같다. 선택 컬럼(`?`)은 `T | null`.
- `Dataset = { [K in FileKind]: 레코드[] }` (예: `dataset.amazon_sales`)
- `Settings { fx_krw_per_usd; safety_days; target_days }`, `DateRange { start; end }`(양 끝 포함)
- `ImportResult { file_name; kind: FileKind | null; rows: 레코드[]; errors: { row: number; message: string }[]; file_error: string | null }`
- `SkuRow { sku; name; amazon_sales_usd; amazon_revenue_krw; coupang_revenue_krw; revenue_krw; ad_spend_usd; ad_spend_krw; ad_sales_usd; amazon_profit_krw; coupang_profit_krw; profit_krw; margin; acos; break_even_acos; ad_status: 'none'|'ok'|'loss'|null }`
- `ReorderRow { sku; name; available; inbound; stock; daily_demand; days_of_cover; lead_time_days; threshold_days; moq; suggested_qty; status: 'stockout'|'risk'|'no_lead_time'|'ok'|'no_demand' }`
- `OverdueRow { po_id; sku; name; expected_date; confirmed_qty; received_qty; shortfall_qty; days_overdue }`
- `SettlementSummaryRow { settlement_id; start; end; sales_usd; fees_usd; refund_usd; other_usd; total_usd }`
- `ActionItem { kind: 'stockout'|'stockout_risk'|'ad_loss'|'coupang_overdue'; sku; name; detail; href }`
- `DecisionItem { kind: 'reorder'|'ad_cut'|'overdue'; sku; name; text; href }`(리포트 ② 결정할 일과 엑셀 결정할 일 시트)
- `Kpis { revenue_krw; amazon_revenue_krw; coupang_revenue_krw; profit_krw; amazon_profit_krw; margin; ad_spend_krw }`
- `KpiChange { revenue_krw; profit_krw; margin_pp; ad_spend_krw }`(전주 대비, 각 `number | null`)
- `WeeklyReport { week; prev_week; headline; current: Kpis; previous: Kpis | null; change: KpiChange | null; reorder: ReorderRow[]; ad_loss: SkuRow[]; overdue: OverdueRow[]; sku_rows: SkuRow[]; prev_sku_rows: SkuRow[] }`(`prev_sku_rows`는 전주 SKU 표. 전주 데이터가 없으면 빈 배열)
- `DashboardModel { base_date: string | null; week: DateRange | null; report: WeeklyReport | null; summary: string[]; trend: { week_start; revenue_krw; amazon_revenue_krw; coupang_revenue_krw; profit_krw }[]; sku_rows; settlement; reorder; overdue; actions; warnings: string[]; coverage: Record<FileKind, { rows; start; end }> }`
- `AiInput { week; prev_week; kpis: { label; current; previous; change }[]; trend: { week; revenue; amazon_revenue; coupang_revenue; profit }[]; movers: { sku; profit_change; revenue; prev_revenue; revenue_change; profit; prev_profit; margin; prev_margin; amazon_revenue; coupang_revenue; ad_spend; prev_ad_spend; acos; break_even_acos; amazon_profit_change; coupang_profit_change }[]; actions: AiAction[] }` (값은 모두 화면 표기 글. `kpis` 6행, `trend` 최대 6, `movers` 최대 5, `actions` 최대 3. 상품명 없음. 규칙은 DATA_SPEC "AI 입력")
- `AiAction`: `kind`로 나뉜다. `{ kind: '발주'; sku; status: '품절'|'품절 위험'; available; inbound; daily_demand; days_of_cover; lead_time; suggested_qty; stockout_outlook }` | `{ kind: '광고 축소'; sku; acos; break_even_acos; ad_spend; prev_ad_spend; ad_loss; revenue_change; margin }` | `{ kind: '쿠팡 미납'; sku; expected_date; confirmed_qty; received_qty; shortfall_qty; days_overdue }`

## 모듈 경계
모듈 사이의 약속만 정한다. 내부 헬퍼는 테스트를 쓰면서 정한다.
- **lib/import**: `importFile(file: { name: string; bytes: Uint8Array }): ImportResult`, `applyImport(base: Dataset | null, results: ImportResult[]): Dataset`. 예외를 던지지 않는다. 양식 정의(`FILE_KINDS` 양식 표 순서, `FILE_KIND_LABELS` 한글명, 종류별 컬럼)도 여기 둔다.
- **lib/metrics**: `computeDashboard(ds: Dataset, settings: Settings): DashboardModel` — **화면이 부르는 유일한 계산 진입점**. 0으로 나누면 `null`. 근거 행 id(`skuRowId(sku)`, `poRowId(poId)`)도 여기서 만든다. `href`와 표의 행 `id`가 같은 함수를 쓴다. 그 밖에 `coverageOf(kind, rows)`(종류별 행 수·기간. 보유 데이터 현황과 업로드 결과 카드가 같이 쓴다), `DEFAULT_SETTINGS`, `validateSettings(s): string | null`(범위 밖이면 사유).
- **lib/report**: `decisionItems(report): DecisionItem[]`(리포트 화면과 엑셀이 같이 쓴다), `toWorkbook(report, warnings, comment?): Promise<ArrayBuffer>`, `toMarkdown(report, warnings, comment?): string`(메신저용 글, 형식은 DATA_SPEC "메신저용 글"), `toAiInput(report, trend): AiInput`, `cleanComment(text): string`(AI 응답 정리), `findUnknownNumbers(comment, input): string[]`(입력에 없는 숫자), `actionLinesMatch(comment, input): boolean`(할 일 줄 확인), `withActionHeads(comment, actions): string`(할 일 줄 머리), `productNames(report): Map<string, string>`, `withProductNames(comment, names): string`(SKU 뒤에 상품명. 브라우저에서만 쓴다). 규칙은 DATA_SPEC "AI 코멘트"
- **lib/sample**: `generateSample(): Dataset`(시드 고정), `templateCsv(kind): string`, `toCsv(kind, rows): string`
- **lib/store**: `load(): Promise<LoadResult>`, `save(dataset, settings): Promise<boolean>`, `clear(): Promise<void>`. 레코드 `{ v: 1, dataset, settings }`. `load()`는 저장된 값이 없거나 읽기에 실패하면 `{ status: 'empty' }`, 값은 있는데 `v`가 다르거나 모양(종류별 배열, 행의 필드와 값 타입, 설정 범위)이 틀리면 `{ status: 'invalid' }`, 맞으면 `{ status: 'ok', dataset, settings }`. 예외를 던지지 않는다.
- **components/DataProvider**: `useData() → { ready, mode: 'sample'|'user', dataset, settings, model, upload(files: File[]): Promise<ImportResult[]>, updateSettings(s): string | null, reset(): Promise<void>, storageError: boolean, loadError: boolean, aiComment, setAiComment }`. `loadError`는 `load()`가 `invalid`였고 아직 다시 저장하지 않은 상태다. `aiComment`·`setAiComment`는 5순위에 더한다.
- **services/gemini**: `summarize(input: AiInput, opts: { apiKey; model; timeoutMs }): Promise<string>`. 시스템 지시는 DATA_SPEC "AI에게 주는 지시". 응답 글이 없거나 시간을 넘기면 예외를 던진다(라우트가 502로 바꾼다)
- **route** `POST /api/report/comment`: 본문 `AiInput` → zod `.strict()` 검증 실패 시 400 `{ error: 'invalid_input' }`(본문이 16KB를 넘음(JSON으로 읽기 전에 확인), JSON이 아님, 정의에 없는 키(안쪽 객체 포함), `kpis`가 6행이 아니거나 `label`이 정한 이름·순서가 아님, `trend`가 7개 이상, `movers`가 6개 이상, `actions`가 4개 이상, `actions` 항목이 `kind`에 정한 키와 다름, `sku`가 1~100자가 아님, `status`가 `품절`·`품절 위험`이 아님, 그 밖의 값 글이 40자를 넘거나 DATA_SPEC "값 모양"이 아님 포함) / `GEMINI_API_KEY`나 `GEMINI_MODEL`이 없으면 Gemini를 부르지 않고 502 / 한 번의 시도는 `summarize` → `cleanComment` → 빈 글 확인 → `findUnknownNumbers` → `actionLinesMatch`이고, 어느 단계든 실패하면 그 시도는 실패다 / 시도는 최대 2번: 첫 시도의 시간 제한은 12초다. 첫 시도가 다시 해 볼 수 있는 이유로 실패하고 남은 시간(27초 − 요청을 받은 뒤 지난 시간)이 5초 이상이면 한 번 더 부르고, 그 시간 제한은 `min(15초, 남은 시간)`이다. 다시 해 볼 수 있는 이유: `summarize` 예외 중 SDK 오류의 `status`가 없거나 500 이상인 것(시간 초과, 연결 오류, 빈 응답, 503·504), `cleanComment` 결과가 빈 글, `findUnknownNumbers`가 숫자를 찾음, `actionLinesMatch`가 `false`. `status`가 400~499인 오류(429 한도 초과, 없는 모델 등)는 다시 해도 같으므로 다시 부르지 않는다 / 마지막 시도까지 실패하면 502 `{ error: 'ai_unavailable' }`(상세 없음. 원인은 서버 로그에만) / 성공 시 200 `{ comment }`(`cleanComment`를 거치고 `withActionHeads`로 할 일 줄 머리를 붙인 글). 실패한 시도마다 서버 로그 한 줄(`[ai-comment]`, 원인 종류, `attempt=1`·`attempt=2`, 원인별 상세: SDK 오류의 `name`·`status`·`message`, 모르는 숫자 앞 10개)을 쓰고, 키·입력·응답 전문은 쓰지 않는다. 이유: 2026-12-11 시험에서 Gemini 무료 티어 호출의 약 10%가 503·504로 실패하거나 15초를 넘겼고, AI 글이 검사에 걸리는 경우도 다시 부르면 대개 통과한다. `export const maxDuration = 30`으로 함수 시간을 두 시도(최대 27초)보다 길게 둔다.

## 데이터 흐름
```
시작:   load() ─ ok → 내 데이터 모드 / empty → generateSample() 샘플 모드(저장 안 함)
                 / invalid → 내 데이터 모드, 빈 데이터, 화면 위 안내(샘플을 넣지 않는다)
        → computeDashboard(dataset, settings) → model → 페이지가 그림
업로드: File[] → importFile()×n → applyImport(샘플 모드면 null, 아니면 dataset) → save() → 결과 카드
리포트: model.report → [엑셀 다운로드] toWorkbook(report, model.warnings)
                     → 메신저용 글 toMarkdown(report, model.warnings) → [복사] 클립보드
                     → [AI 코멘트 생성] toAiInput(report, model.trend) → POST /api/report/comment
                       → Gemini → cleanComment → findUnknownNumbers → actionLinesMatch → withActionHeads
                       → (브라우저) withProductNames → aiComment
                       (aiComment가 있으면 엑셀과 메신저용 글에 함께 넣는다)
```
- 올린 원본 데이터는 서버로 보내지 않는다. 서버로 가는 것은 `toAiInput`의 집계 수치뿐이다.

## 상태 관리
- 앱 상태는 `DataProvider` 하나에 둔다: 데이터, 설정, 계산 결과(`model`), AI 코멘트.
- 데이터나 설정이 바뀌면 `computeDashboard`로 `model`을 다시 만들고, AI 코멘트는 지운다.
- AI 코멘트 응답이 왔을 때 요청을 보낸 `report`가 지금의 `model.report`와 다르면(그사이 데이터나 설정이 바뀌면) 응답을 버린다. 만드는 중·실패 상태는 AI 코멘트 카드 안에만 둔다.
- 저장에 실패하면 `storageError`로 알리고, 메모리의 데이터로 계속 쓴다. 다음 저장이 성공하거나 [내 데이터 지우기]로 샘플로 돌아가면 `storageError`를 내린다.

## 오류 처리
| 상황 | 처리 |
|---|---|
| 가져오기 | 파일 오류는 `file_error`, 행 오류는 `{ row, message }`(행 번호는 헤더를 1행으로 센 엑셀 행 번호. `message`에는 행 번호를 넣지 않고 화면이 `n행: `을 붙인다). `file_error`가 `null`인 결과만 반영하고, 파일 하나가 실패해도 나머지는 반영 |
| 계산 불가 | `null` → 화면 "—". 원인은 `model.warnings` |
| 저장 실패 | `storageError`로 알림 띠. 메모리 데이터는 계속 사용. 다음 저장이 성공하거나 샘플로 돌아가면 띠를 내린다 |
| 저장 데이터를 읽지 못함 | `load()`가 `invalid`. 샘플로 바꾸지 않고 빈 데이터(내 데이터 모드)로 시작해 안내한다. 다시 올리면 저장 레코드를 덮어쓰고, [내 데이터 지우기]를 누르면 샘플로 돌아간다 |
| 예상 못 한 오류 | 페이지의 오류는 `app/error.tsx`, root layout(`DataProvider`·`AppShell`)의 오류는 `app/global-error.tsx`가 잡는다. 둘 다 [다시 시도], [저장 데이터 지우기](`clear()` 후 새로고침) |
| AI | 서버는 실패하면 한 번 다시 시도하고(첫 시도 12초, 둘을 합쳐 27초 안), 그래도 실패하면 502다. 브라우저는 35초가 지나면 요청을 끊는다(서버의 함수 제한 30초에 콜드 스타트·네트워크 시간을 더해도 서버의 답이 먼저 오게). 실패 안내와 [다시 시도]. 실패해도 이전 코멘트와 3줄 요약은 그대로 |

## 테스트
| 대상 | 방법 |
|---|---|
| `lib/**` | Vitest node 환경. 손으로 계산한 수치를 fixture로 쓴다(DATA_SPEC 예시) |
| 가져오기 | 샘플 CSV 왕복(`toCsv` → `importFile`) 오류 0건. EUC-KR(6순위)은 바이트를 테스트 안에 직접 적는다(`'상품'` = `0xBB 0xF3 0xC7 0xB0`) |
| 샘플 시나리오 | `computeDashboard(generateSample())`에 광고 손실·품절 위험·쿠팡 미납이 각 1건 이상 |
| 메신저용 글 | 샘플 리포트로 첫 줄 = `headline`, 절 순서, 표·제목 기호·굵게(`#`, `**`, 세로 막대)가 없음을 확인. 결정할 일 0건, 전주 없음, 경고 없음, 코멘트 있음·공백만인 경우 |
| 컴포넌트·Provider | 파일 맨 위 `// @vitest-environment jsdom`, Testing Library로 렌더링·빈 상태·상호작용 확인. `idb-keyval`은 mock |
| 라우트·services | `vi.mock('server-only', () => ({}))`. 라우트는 `@/services/gemini`를 mock해 200·400·502 확인, services는 `@google/genai`를 mock해 모델·지시문·타임아웃 전달과 빈 응답 예외 확인. 실제 Gemini는 테스트에서 부르지 않는다(키 없이 CI 통과) |
