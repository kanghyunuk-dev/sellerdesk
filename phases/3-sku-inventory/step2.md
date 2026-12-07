# Step 2: inventory-page

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/AGENTS.md`
- `/docs/PRD.md` (화면 `/inventory`, F2, 근거 행 링크)
- `/docs/DESIGN.md` (표, 배지, 용어 툴팁의 상태 배지·지연 일수 예시)
- `/docs/DATA_SPEC.md` (발주 추천, 재고 상태, 쿠팡 미납, 경계값)
- `/src/types/index.ts` (`ReorderRow`, `OverdueRow`, `Settings`)
- `/src/components/SkuTable.tsx`, `/src/app/sku/page.tsx`와 테스트 (이전 step의 표·페이지 작성 방식)
- `/src/components/`의 `Card`, `Badge`, `PageHeader`, `WarningBox`, `TermTooltip`, `rowAnchor`, `useHashTarget`, `Sidebar`
- `/src/lib/format.ts`

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

테스트를 먼저 쓴다(jsdom). 값은 `model`과 `settings`에서 가져와 표시만 한다.

### `src/components/ReorderTable.tsx` (`'use client'`)

```ts
export function ReorderTable(props: { rows: ReorderRow[]; settings: Settings; highlightId?: string | null }): JSX.Element;
```

- 표 스타일은 `SkuTable`과 같다(`overflow-x-auto`, 숫자 `text-right tabular-nums`).
- 열: 상태 / SKU / 상품명 / 재고(가용 + 입고 예정) / 일평균 수요 / 소진 예상일 / 리드타임 / 기준 일수 / 추천 수량
  - 머리글 재고·일평균 수요·소진 예상일·기준 일수·추천 수량은 `TermTooltip`(`TERM_TIPS`).
  - 재고 `formatInt(stock)`, 일평균 수요 `formatDecimal1(daily_demand)`, 소진 예상일 `formatDays(days_of_cover)`, 리드타임 `formatDays(lead_time_days)`, 기준 일수 `formatDays(threshold_days)`, 추천 수량 `formatInt(suggested_qty)`. 추천 수량이 `moq`와 같고 `moq`가 있으면 옆에 보조 색 `MOQ`.
  - 상태 배지: `stockout` → `품절`(negative), `risk` → `품절 위험`(warning), `ok` → `정상`(positive), `no_demand` → `수요 없음`(neutral). 근거 툴팁(`underline={false}`):
    - `stockout`: `재고 0개 · 일평균 수요 ${formatDecimal1(daily_demand)}개`
    - `risk`: `소진 예상 ${formatDays(days_of_cover)} < 리드타임 ${formatDays(lead_time_days)} + 안전재고 ${formatDays(settings.safety_days)} = ${formatDays(threshold_days)}`
    - `ok`, `no_demand`: 툴팁 없음
- 행 `id = skuRowId(sku)`, `highlightId`와 같으면 강조 클래스.
- 비어 있으면 `재고 데이터가 없습니다`.
- 행 순서는 `rows` 그대로(이미 긴급한 순).

### `src/components/OverdueTable.tsx` (`'use client'`)

```ts
export function OverdueTable(props: { rows: OverdueRow[]; baseDate: string | null; highlightId?: string | null }): JSX.Element;
```

- 열: PO(`font-mono`) / SKU(`font-mono`) / 상품명(`null`이면 `—`) / 확정 / 입고 / 부족(`text-red-600`) / 입고 예정일 / 지연
- 지연 칸: `${days_overdue}일`을 `TermTooltip`(`underline={false}`)으로 감싸고 근거 `기준일 ${baseDate} − 입고 예정일 ${expected_date}`.
- 행 `id = poRowId(po_id)`, `highlightId`와 같으면 강조 클래스.
- 비어 있으면 `미납 발주가 없습니다.`

### `src/app/inventory/page.tsx` (`'use client'`)

- `ready`가 아니면 `불러오는 중…`.
- `PageHeader`(제목 `재고·발주`, 부제 `periodSubtitle(model)`), `WarningBox`.
- 설정 안내 한 줄(`text-sm text-neutral-500`): `안전재고 ${settings.safety_days}일 · 목표 보유일 ${settings.target_days}일 기준입니다. 설정은 데이터 화면에서 바꿉니다.` (데이터 화면 링크는 4순위 phase에서 더한다)
- `Card`(제목 `발주 추천`, `count = model.reorder.length`) 안에 `ReorderTable`, 그 아래 `Card`(제목 `쿠팡 미납`, `count = model.overdue.length`) 안에 `OverdueTable`. `highlightId`는 `useHashTarget(...)`.
- 이 화면은 `report`가 `null`이어도 그린다(재고·미납은 기준일로 계산한다).

### 사이드바 메뉴

`Sidebar.tsx`의 메뉴 배열에 `{ href: '/inventory', label: '재고·발주' }`를 'SKU 성과' 다음에 더하고, `Sidebar.test.tsx`에 확인을 더한다.

### 테스트 (반드시 포함)

- ReorderTable: 상태 배지 네 종류와 `stockout`·`risk` 툴팁 문구, `MOQ` 표시(같을 때만), `null` 칸 `—`, 빈 상태, 강조
- OverdueTable: 부족·지연 표시와 지연 툴팁 문구, 빈 상태, 강조
- `src/app/inventory/page.test.tsx`: 실제 샘플 모델로 설정 안내 문구(14일·60일), `품절 위험` 배지 1개, 미납 1행, 해시 `#po-<미납 PO id>`이면 그 행 강조, 불러오는 중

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
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (컴포넌트에서 계산하지 않는다, 텍스트로만 렌더링)
3. 결과에 따라 `phases/3-sku-inventory/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 소진 예상일, 기준 일수, 추천 수량, 지연 일수를 컴포넌트에서 계산하지 마라. 이유: `ReorderRow`·`OverdueRow`에 이미 있다 (AGENTS.md CRITICAL).
- 설정을 바꾸는 입력을 만들지 마라. 이유: 설정 변경은 데이터 화면(4순위)에서 한다.
- `/report`, `/data` 메뉴를 더하지 마라. 이유: 그 화면을 만드는 phase에서 더한다.
- 기존 테스트를 깨뜨리지 마라
