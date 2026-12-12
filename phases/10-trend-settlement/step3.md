# Step 3: settlement-table

SKU 성과 화면의 SKU 표 아래에 "정산 요약" 표를 둔다. 데이터는 step 1의 `model.settlement`다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/PRD.md`의 "화면"(`/sku` SKU 성과) 행
- `/docs/DATA_SPEC.md`의 "계산 규칙" 표의 "정산 요약 (6순위)" 행
- `/docs/DESIGN.md`의 "카드", "표", "타이포그래피" 절
- `/docs/BROWSER_TESTING.md`의 S3-7
- `/src/types/index.ts` (`SettlementSummaryRow`)
- `/src/lib/format.ts` (`formatUsd`, `DASH`)
- `/src/components/Card.tsx`와 테스트
- `/src/components/SkuTable.tsx` (표 클래스와 숫자 정렬 예)
- `/src/app/sku/page.tsx`와 테스트
- 이전 step에서 만든 `/src/lib/metrics/settlement.ts`

## 작업

테스트를 먼저 쓴 뒤 구현한다.

### 1. 카드 제목 옆 안내 (`src/components/Card.tsx`)

- `note?: ReactNode`를 더한다. 있으면 제목(`<h2>`) 바로 옆에 `text-xs text-neutral-500`로 그린다. 제목의 접근 가능한 이름에는 들어가지 않게 `<h2>` 밖에 둔다.
- 기존 사용처는 바꾸지 않는다(없으면 지금과 같다).

### 2. `SettlementTable` (`src/components/SettlementTable.tsx`)

```tsx
export function SettlementTable({ rows }: { rows: SettlementSummaryRow[] }): JSX.Element
```

- DESIGN "표" 클래스, 바깥은 `overflow-x-auto`.
- 열 머리: 정산 ID, 기간, 판매, 수수료, 환불, 기타, 합계. 기간은 `start ~ end`(`2026-11-16 ~ 2026-11-29`). 금액 다섯 칸은 `formatUsd`, 오른쪽 정렬 `tabular-nums`.
- 행 순서는 받은 그대로(정렬은 `lib`가 한다).
- `rows`가 비면 표 대신 `<p className="text-sm text-neutral-500">정산 데이터가 없습니다</p>`.
- `settlement_id`는 사용자 값이다. 텍스트로만 그린다.

### 3. SKU 성과 화면 (`src/app/sku/page.tsx`)

- `Card`(제목 "정산 요약", `note` "이익 계산에는 쓰지 않습니다") 안에 `SettlementTable rows={model.settlement}`.
- 자리: SKU 카드 아래. 완성된 주가 없을 때는 빈 상태("완성된 주가 없습니다") 아래. 두 경우 모두 보인다.

### 4. 테스트

`src/components/Card.test.tsx`: `note`가 제목 옆에 보이고 `heading`의 이름에는 들어가지 않는다. 없으면 그리지 않는다.

`src/components/SettlementTable.test.tsx` (`// @vitest-environment jsdom`):
- 열 머리 7개가 이 순서다
- 행 두 개: 정산 ID, 기간 `start ~ end`, 금액이 `formatUsd` 형식(음수 포함)이고 받은 순서대로다
- 빈 배열이면 "정산 데이터가 없습니다"이고 표가 없다

`src/app/sku/page.test.tsx`:
- 샘플이면 "정산 요약" 제목과 "이익 계산에는 쓰지 않습니다", 행 수가 `model.settlement` 수와 같다
- 완성된 주가 없고 `settlement`가 빈 데이터면 빈 상태 아래에 "정산 데이터가 없습니다"

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·새 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/components/SettlementTable.tsx`)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (사용자 값은 텍스트로만, 계산은 `lib`)
3. 결과에 따라 `phases/10-trend-settlement/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 화면에서 금액을 더하거나 원으로 환산하지 마라. 이유: 정산 요약은 `lib`가 만든 달러 값을 그대로 보여 준다.
- SKU 표, 표 아래 안내 문장, 빈 상태 문구를 바꾸지 마라. 이유: BROWSER_TESTING S3·S9가 이 글자로 확인한다.
- `Card`의 기존 props 동작을 바꾸지 마라. 이유: 모든 화면이 쓴다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 이 브랜치에서 고쳤고, 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
