# Step 6: analysis-pages

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/CLAUDE.md`
- `/docs/PRD.md` (화면 `/sku`·`/inventory`, 해시 링크, F3, 상태별 화면)
- `/docs/UI_GUIDE.md` (표, 배지, 용어 툴팁)
- `/docs/DATA_SPEC.md` (경계값: `ad_status`, 재고 상태)
- `/docs/ARCHITECTURE.md`
- 이전 산출물: `/src/providers/DataProvider.tsx`(`useData`), `/src/components/*`(AppShell, KpiCards 등 기존 스타일), `/src/types/index.ts`(`SkuRow`, `ReorderRow`, `OverdueRow`, `SettlementSummaryRow`), `/src/lib/format.ts`, `/src/app/page.tsx`

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

SKU 성과(`/sku`)와 재고·발주(`/inventory`) 화면을 만든다. 모든 숫자는 `useData().model`에서 읽고, 컴포넌트에서 계산하지 않는다(표시 형식은 `lib/format`). 컴포넌트는 테스트를 먼저 쓴다(`// @vitest-environment jsdom`).

1. **`src/components/useHashTarget.ts`** — `useHashTarget(): string | null`
   - 마운트 시와 `hashchange` 때 `location.hash`(앞의 `#` 제거)를 돌려준다. 해당 id의 요소가 있으면 `scrollIntoView({ block: 'center' })`.
   - 테스트에서 `Element.prototype.scrollIntoView`는 mock한다.
2. **`src/components/Term.tsx`** — `<Term name="acos">ACoS</Term>`. ACoS, ROAS, TACoS, 손익분기 ACoS, 리드타임, 소진 예상일의 한 줄 설명. 점선 밑줄, 마우스 호버와 키보드 포커스(`tabIndex=0`) 모두에서 설명이 보인다. 설명 예: 손익분기 ACoS "광고 전 마진율. ACoS가 이보다 크면 광고로 팔수록 손해".
3. **`src/components/Badge.tsx`** — 톤(`loss`·`warn`·`ok`·`neutral`)별 배지(UI_GUIDE).
4. **`/sku` — `src/app/sku/page.tsx`** + `src/components/SkuTable.tsx`, `src/components/SettlementTable.tsx`, `src/components/PeriodSelect.tsx`
   - `PeriodSelect`: 직전 주 / 최근 4주 / 전체 버튼(`setPeriod`), 선택된 기간 날짜(`model.range`) 표시.
   - `SkuTable` 컬럼: SKU·상품명, 아마존 매출, 쿠팡 매출, 순이익, 마진율, 수수료(배지 '실제'/'추정', `null`이면 "—"), 광고비, ACoS, 손익분기 ACoS, 상태.
     - 상태 문구: `loss` "광고 손실", `no_ad_sales` "광고 매출 없음", `pre_ad_loss` "광고 전 적자"(셋 다 `loss` 배지), `ok` "정상", `none` "광고 없음", `null` "—".
     - 상태 칸에 근거 툴팁: "ACoS 62.0% > 손익분기 46.1%".
     - 각 행 `id="sku-<encodeURIComponent(sku)>"`. `useHashTarget()`과 같으면 강조(UI_GUIDE 강조 행).
     - 기간에 행이 없으면 "이 기간에 데이터가 없습니다".
   - `SettlementTable`: 정산 ID, 기간, 판매, 수수료, 환불, 기타, 합계(USD). 정산 데이터가 없으면 "정산 데이터가 없습니다 · 정산 파일을 올리면 SKU별 실제 수수료율을 씁니다".
   - 상단에 `model.warnings`.
5. **`/inventory` — `src/app/inventory/page.tsx`** + `src/components/ReorderTable.tsx`, `src/components/OverdueTable.tsx`
   - 기준일(`model.base_date`) 표시. 설정값(안전재고, 목표 보유일)을 한 줄로 보여 준다.
   - `ReorderTable` 컬럼: SKU·상품명, 재고, 일평균 수요, 소진 예상일, 리드타임, 추천 수량, 상태(`stockout` "품절", `risk` "발주 필요", `ok` "정상", `no_demand` "판매 없음"). 소진 예상일 칸 툴팁: "소진 12일 < 리드타임 45일 + 안전재고 14일". 행 id `sku-<…>`, 해시 강조.
   - `OverdueTable` 컬럼: PO, SKU·상품명, 예정일, 확정 수량, 입고 수량, 부족 수량, 지연 일수. 행 id `po-<encodeURIComponent(po_id)>`, 해시 강조. 없으면 "미납 발주가 없습니다".
6. 표는 `overflow-x-auto`로 감싸 모바일에서 가로 스크롤한다. 사용자 값은 텍스트로만 렌더링한다.

**테스트**: 각 표의 렌더링(행 수, `null` → "—", 상태 문구), 빈 상태 문구, 해시와 같은 id의 행 강조, `PeriodSelect` 클릭 시 `setPeriod` 호출, `Term` 설명 노출.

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
   - CLAUDE.md CRITICAL 규칙을 위반하지 않았는가? (컴포넌트에서 계산 금지, 텍스트 렌더링)
3. 결과에 따라 `phases/0-mvp/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 표 정렬·검색·필터 UI, 캠페인 표, SKU 상세 페이지를 만들지 마라. 이유: MVP 범위 밖이다(PRD 제외 사항). 행 순서는 lib가 정한 순서 그대로 쓴다.
- `useSearchParams`나 `?sku=` 쿼리를 쓰지 마라. 이유: 딥링크는 해시(`#sku-…`)로 통일했다(Suspense 경계가 필요 없다).
- 툴팁·표 라이브러리를 추가하지 마라. 이유: ADR 의존성 목록 밖이다.
- 기존 테스트를 깨뜨리지 마라
