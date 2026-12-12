# Step 1: sku-page

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/AGENTS.md`
- `/docs/PRD.md` (화면 `/sku`, F2, 상태별 화면)
- `/docs/DESIGN.md` (표, 배지, 용어 툴팁의 상태 배지 예시, 경고와 빈 상태)
- `/docs/DATA_SPEC.md` (경계값의 `ad_status`)
- `/src/types/index.ts` (`SkuRow`, `Kpis`)
- `/src/components/`의 `Card`, `Badge`, `PageHeader`(`periodSubtitle`), `WarningBox`, `EmptyState`, `TermTooltip`(`TERM_TIPS`), `rowAnchor`, `useHashTarget`, `Sidebar`
- `/src/app/page.tsx`와 `/src/app/page.test.tsx` (페이지와 페이지 테스트 작성 방식)
- `/src/lib/format.ts`

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

테스트를 먼저 쓴다(jsdom). 값은 `model`에서 가져와 표시만 한다.

### `src/components/SkuTable.tsx` (`'use client'`)

```ts
export function SkuTable(props: { rows: SkuRow[]; totals: Kpis; highlightId?: string | null }): JSX.Element;
```

주간 리포트(4-weekly-report)의 ④ SKU 상세에서도 그대로 다시 쓴다.

- `overflow-x-auto`로 감싼 `table w-full text-sm`. 머리 `bg-neutral-50 text-left text-xs font-medium text-neutral-500`, 칸 `border-t border-neutral-100 px-3 py-2`, 숫자 칸 `text-right tabular-nums`.
- 열: SKU(`font-mono`) / 상품명 / 아마존 매출 / 쿠팡 매출 / 순이익 / 마진율 / 광고비 / ACoS / 손익분기 ACoS / 상태
  - 머리글 중 쿠팡 매출·순이익·마진율·ACoS·손익분기 ACoS는 `TermTooltip`(`TERM_TIPS`)으로 감싼다.
  - 상품명: `truncate`와 `title`에 전체 이름. `null`이면 `text-neutral-400`으로 `상품 마스터 없음`.
  - 아마존 매출 `formatKrw(amazon_revenue_krw)`, 쿠팡 매출 `formatKrw(coupang_revenue_krw)`(`null`이면 `—`), 순이익 `formatKrw(profit_krw)`(음수면 `text-red-600`), 마진율 `formatPercent(margin)`(음수면 `text-red-600`), 광고비 `formatKrw(ad_spend_krw)`, ACoS `formatPercent(acos)`(`loss`면 `text-red-600`), 손익분기 `formatPercent(break_even_acos)`.
  - 상태: `loss` → `Badge negative` `광고 손실`, `ok` → `Badge positive` `정상`, `none` → `Badge neutral` `광고 없음`, `null` → `—`. `loss`와 `ok` 배지는 `TermTooltip`(`underline={false}`)으로 근거를 붙인다:
    - `loss`이고 `acos`가 `null`: `광고비 ${formatKrw(ad_spend_krw)}, 광고 매출 0 — 광고 손실`
    - `loss`: `ACoS ${formatPercent(acos)} > 손익분기 ACoS ${formatPercent(break_even_acos)} — 광고비가 광고로 번 이익보다 큽니다`
    - `ok`: `ACoS ${formatPercent(acos)} ≤ 손익분기 ACoS ${formatPercent(break_even_acos)}`
- 행 `id = skuRowId(sku)`. `highlightId`와 같으면 `HIGHLIGHT_ROW_CLASS`, 첫 칸에 `HIGHLIGHT_CELL_CLASS`.
- 맨 아래 합계 행(`tfoot`, `bg-neutral-50 font-semibold`): `합계`(SKU·상품명 두 칸 병합), `totals.amazon_revenue_krw`, `totals.coupang_revenue_krw`, `totals.profit_krw`, `totals.margin`, `totals.ad_spend_krw`, 나머지 세 칸은 비운다.
- 행 순서는 `rows` 그대로(이미 매출 높은 순). 컴포넌트에서 정렬하지 않는다.

### `src/app/sku/page.tsx` (`'use client'`)

- `ready`가 아니면 `불러오는 중…`.
- `PageHeader`(제목 `SKU 성과`, 부제 `periodSubtitle(model)`), `WarningBox`.
- `report`가 `null`이면 `EmptyState`(`완성된 주가 없습니다`, 개요와 같은 설명).
- 리포트가 있으면 `Card`(제목 `SKU ${rows.length}개 · 매출 높은 순`) 안에 `SkuTable`(`rows = report.sku_rows`, `totals = report.current`, `highlightId = useHashTarget(...)`).
- 표 아래 `text-sm text-neutral-500` 안내: `순이익은 환불 제외 금액입니다. 아마존 수수료는 상품 마스터의 판매 수수료율과 FBA 수수료로 계산합니다.`
- 정산 요약 표는 6순위 phase에서 더한다.

### 사이드바 메뉴

`src/components/Sidebar.tsx`의 메뉴 배열에 `{ href: '/sku', label: 'SKU 성과' }`를 '개요' 다음에 더하고, `Sidebar.test.tsx`에 이 메뉴와 활성 상태(`/sku`) 확인을 더한다.

### 테스트 (반드시 포함)

- SkuTable: 열 머리, 상품명 `null` 문구, 쿠팡 매출 `null` → `—`, 음수 순이익 빨간색, 상태 배지 세 종류와 `loss` 툴팁 문구(두 경우), 합계 행 값, `highlightId` 행 강조
- `src/app/sku/page.test.tsx`: 실제 샘플 모델(`computeDashboard(generateSample(), DEFAULT_SETTINGS)`)로 12행, 안내 문구, `광고 손실` 배지 1개, 해시 `#sku-<광고 손실 SKU>`이면 그 행에 강조 클래스, 불러오는 중, `report = null`이면 빈 상태

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 새 테스트 포함 전체 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가?
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (컴포넌트에서 합계·비율·환산을 계산하지 않는다, 텍스트로만 렌더링)
3. 결과에 따라 `phases/3-sku-inventory/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 합계 행을 `rows`를 더해서 만들지 마라. 이유: 합계는 `lib`이 계산한 `report.current`(Kpis)를 쓴다 (AGENTS.md CRITICAL).
- 달러 광고비를 화면에서 원화로 바꾸지 마라. 이유: `SkuRow.ad_spend_krw`가 이미 있다. 환산은 `toKrw`로만 한다.
- 정렬·필터 기능, SKU 상세 화면을 만들지 마라. 이유: PRD MVP 제외 사항이다.
- `/inventory`, `/report` 메뉴를 더하지 마라. 이유: 그 화면을 만드는 step에서 더한다.
- 기존 테스트를 깨뜨리지 마라
