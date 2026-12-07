# Step 8: inventory-warning

사용자가 정한 규칙을 반영한다: 최근 28일 판매·쿠팡 입고가 있는데 재고 파일의 가장 최근 `snapshot_date`에 행이 없는 SKU를 `warnings`에 알린다. 발주 계산은 바꾸지 않는다. `docs/DATA_SPEC.md`의 경고 행(③)은 이미 고쳐져 있다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 새 규칙과 현재 코드를 파악하라:

- `/docs/DATA_SPEC.md` (계산 규칙의 `일평균 수요`, `재고`, `경고` 행)
- `/src/lib/metrics/reorder.ts`, `/src/lib/metrics/reorder.test.ts`
- `/src/lib/metrics/dashboard.ts`, `/src/lib/metrics/dashboard.test.ts`
- `/src/lib/metrics/period.ts` (`addDays`, `inRange`, `compareDates`)
- `/src/lib/sample/generate.test.ts`

## 작업

테스트를 먼저 쓰고 구현한다.

### 1. 재고 파일에 없는 판매 SKU 찾기 (`src/lib/metrics/reorder.ts`)

```ts
export function findSkusMissingFromInventory(
  ds: Dataset,
  baseDate: string | null,
): { snapshot_date: string; skus: string[] } | null;
```

- `baseDate`가 `null`이거나 `ds.inventory`가 비면 `null`.
- 대상 SKU: 일평균 수요와 같은 기간(기준일 포함 28일, `computeReorder`와 같은 기간·같은 합산)에 아마존 판매 수량 + 쿠팡 `received_qty` 합이 0보다 큰 SKU.
- 그중 재고 파일의 가장 최근 `snapshot_date`(`computeReorder`가 쓰는 날짜와 같다)에 행이 하나도 없는 SKU를 모은다. 상품 마스터에 없는 SKU도 포함한다.
- 그런 SKU가 없으면 `null`. 있으면 `{ snapshot_date: 가장 최근 날짜, skus: SKU 오름차순 }`.
- `computeReorder`와 기간·최신 날짜를 계산하는 코드를 따로 두 벌 만들지 말고, 기존 내부 함수(`collectLatestInventory`, `collectDemandUnits` 등)를 함께 쓴다. 이유: 두 계산의 기준이 어긋나면 안 된다.
- SKU를 키로 쓰는 집계는 `Map`/`Set`을 쓴다. 날짜 비교는 `period.ts` 헬퍼로 한다.
- 테스트 (`reorder.test.ts`):
  - 최신 날짜 2026-11-29에 A만 있고, B는 2026-11-28 행만 있으며 최근 28일 판매가 있다 → `{ snapshot_date: '2026-11-29', skus: ['B'] }`. 이때 `computeReorder`는 지금처럼 A만 돌려준다
  - 쿠팡 입고만 있고 재고 행이 없는 SKU → 포함
  - 28일 기간 밖에만 판매가 있는 SKU, 판매가 없는 SKU → 포함하지 않음
  - 상품 마스터에 없는 SKU가 판매되고 재고 행이 없다 → 포함
  - 재고 파일이 비었거나 `baseDate`가 `null` → `null`
  - 모든 판매 SKU가 최신 날짜에 있다 → `null`

### 2. 경고 문구 (`src/lib/metrics/dashboard.ts`)

- `findSkusMissingFromInventory(ds, baseDate)`가 `null`이 아니면 `warnings` 맨 끝에 `재고 파일의 최신 날짜(${snapshot_date})에 없는 판매 SKU: ${skus.join(', ')}`를 더한다.
- 이 경고는 상품 마스터·주간 리포트 유무와 관계없이 붙인다. 지금 `buildWarnings`는 상품 마스터가 비면 그 문구 하나만, 리포트가 없으면 빈 배열을 돌려주는데, 그 두 경우에도 이 경고는 뒤에 붙어야 한다. 기존 경고의 문구와 순서는 바꾸지 않는다.
- 테스트 (`dashboard.test.ts`):
  - 판매 SKU 하나가 최신 재고 날짜에 없다 → `warnings`의 마지막 항목이 위 문구, `reorder`와 `actions`에는 그 SKU가 없다
  - 상품 마스터가 비고 같은 상황 → `['마진 계산에는 상품 마스터가 필요합니다', '재고 파일의 최신 날짜(…)에 없는 판매 SKU: …']`
  - 재고 파일이 비면 이 경고가 없다(기존 `상품 마스터가 비면 상품 마스터 필요 경고만 표시한다` 테스트가 그대로 통과해야 한다)
- 기존 테스트의 fixture가 새 경고 조건에 걸려 `warnings` 기대값과 달라지면, 기대값을 지우지 말고 fixture에 최신 날짜 재고 행을 더해 원래 의도를 지킨다.

### 3. 샘플

샘플 데이터는 모든 판매 SKU의 재고 행이 최신 날짜에 있어야 한다. `generate.test.ts`의 `warnings` 빈 배열 기대가 그대로 통과해야 한다. 통과하지 않으면 샘플 생성기의 재고 행을 고친다(다른 샘플 기대값은 바꾸지 않는다).

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·추가 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (새 파일 없음)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (계산은 lib 순수 함수, SKU 키 집계는 `Map`/`Set`, 날짜는 `period.ts` 헬퍼)
3. 결과에 따라 `phases/1-metrics/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `computeReorder`의 결과(대상 SKU, 재고, 수요, 상태, 추천 수량, 정렬)를 바꾸지 마라. 이유: 재고를 모르는 SKU는 발주 계산에 넣지 않기로 했다(DATA_SPEC 경고 ③).
- 기존 경고 문구와 순서, 다른 계산 규칙을 바꾸지 마라.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라.
- `docs/`, `src/types/index.ts`를 고치지 마라. 이유: 문서는 이미 고쳐져 있고, 경고는 `string[]`이라 타입은 그대로다.
- 패키지를 설치하거나 `package.json`, `package-lock.json`을 바꾸지 마라.
- `.gitignore`, `scripts/`, `.claude/`, `.codex/`, `.github/`, `AGENTS.md`, `CLAUDE.md`를 고치지 마라. 이유: 이 step의 범위가 아니다.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지). 이유: 이 브랜치는 이미 push되어 있다.
