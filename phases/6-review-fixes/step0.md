# Step 0: metrics-precision

코드 리뷰에서 확인한 계산 오차 2건을 고친다. 문서(`docs/DATA_SPEC.md`)는 이 브랜치에서 이미 고쳤다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 맨 위 "금액" 줄(toKrw 반올림), "발주 추천"·"재고 상태" 행
- `/src/lib/metrics/fx.ts`, `/src/lib/metrics/fx.test.ts`
- `/src/lib/metrics/reorder.ts`(`computeReorder`, `getReorderStatus`, `computeSuggestedQty`), `/src/lib/metrics/reorder.test.ts`
- `/src/lib/format.ts`의 `formatDays`(소진 예상일 표시)

## 작업

테스트를 먼저 쓰고, 실패를 확인한 뒤 구현을 고친다.

### 1. 소진 예상일을 한 번만 나눈다 (`src/lib/metrics/reorder.ts`)

지금은 `dailyDemand = units / 28`로 나눈 뒤 `stock / dailyDemand`로 한 번 더 나눈다. 재고 9, 28일 수량 9이면 27.999999999999996이 나와 화면은 "27일"이 되고, 기준 일수가 28이면 `risk`로 잘못 판정한다.

- `days_of_cover`는 `stock * 28 / units`(28일 수량)로 한 번에 나눈다. 수량이 0이면 지금처럼 `null`이다.
- `daily_demand`(표시용 `units / 28`)와 추천 수량 계산은 바꾸지 않는다.
- 테스트(`reorder.test.ts`):
  - 재고 9, 28일 수량 9 → `days_of_cover`가 정확히 `28`(`toBe(28)`)
  - 같은 SKU에서 리드타임 + 안전재고 = 28이면 `ok`(같으면 risk가 아니다), 29이면 `risk`

### 2. toKrw 반올림 (`src/lib/metrics/fx.ts`)

`Math.round(usd * fx)`는 곱셈 오차 때문에 38.5원이 38원(38.4999…)이 되고, 음수 −2,817.5는 −2,817로 0 쪽으로 반올림한다.

- 시그니처는 그대로 `toKrw(usd: number, fxKrwPerUsd: number): number`.
- 곱한 값을 소수 6자리에서 먼저 정리한 뒤(예: `Number(x.toFixed(6))`) 원 단위로 반올림한다. 0.5원은 0에서 먼 쪽으로 올린다: 38.5 → 39, −2,817.5 → −2,818.
- 결과가 0이면 `-0`이 아니라 `0`을 돌려주는 지금 동작을 지킨다.
- 테스트(`fx.test.ts`)에 더한다:
  - 판매 $4.15, 수수료율 15%, FBA $3.50인 판매 1개의 수수료 뒤 금액: `toKrw(4.15 - (4.15 * 0.15 + 1 * 3.5), 1_400)` → `39`(지금은 곱이 38.4999999999998이라 38이 나온다)
  - `toKrw(-2817.5, 1)` → `-2818`(지금은 −2,817)
  - 환율 1로 1.5 → 2, −1.5 → −2, 2.4 → 2, −2.4 → −2
  - 기존 `-0` 테스트는 그대로 통과해야 한다

### 3. 샘플 기대값

toKrw가 바뀌어 샘플 기반 테스트의 기대 숫자가 1원 단위로 달라질 수 있다. 그런 경우에만, 달라진 숫자를 새 계산값으로 바꾼다. 바꾼 테스트 파일과 숫자(이전 → 이후)를 summary에 적는다. 달라지지 않았으면 summary에 "샘플 숫자 변화 없음"이라고 적는다.

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·추가 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - KRW 환산은 여전히 `toKrw` 한 곳에서만 하는가?
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib`에서 react·next import 없음, 0으로 나누면 `null`)
3. 결과에 따라 `phases/6-review-fixes/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약(샘플 숫자 변화 포함)"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `npm run dev`(`next dev`)를 실행하지 마라. 이유: 같은 폴더에서 이미 개발 서버가 돌고 있다.
- `daily_demand`, 추천 수량, 재고 상태 순서와 문구를 바꾸지 마라. 이유: 이번 수정은 소진 예상일의 나눗셈 오차뿐이다.
- 경고(`warnings`), 엑셀, 컴포넌트를 고치지 마라. 이유: 다음 step에서 한다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 고쳤고 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라. 바꿀 수 있는 기대값은 위 3의 반올림으로 달라진 샘플 숫자뿐이다.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지). 이유: 이 브랜치는 push된다.
