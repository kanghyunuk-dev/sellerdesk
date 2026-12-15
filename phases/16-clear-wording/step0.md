# Step 0: ai-outlook-wording

AI 코멘트의 품절 전망 문구를 바꾼다. `오늘 발주해도 약 31일 품절`은 "31일 뒤에 품절된다"로 읽힐 수 있고, "오늘"은 실제 오늘이 아니라 기준일이다. 그래서 `바로 발주해도 약 31일간 품절`로 쓴다. 일수 계산은 다음 step의 3줄 요약도 쓰므로 함수 하나로 뺀다.

지금 `src/services/gemini.test.ts`의 한 테스트가 실패하는 것은 정상이다. 이 테스트는 시스템 지시를 `docs/DATA_SPEC.md` 원문과 비교하는데 문서가 먼저 바뀌었다. 이 step에서 통과하게 만든다.

## 읽어야 할 파일

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "계산 규칙" > "품절 예상 일수", "AI 코멘트 (5순위)" > "AI 입력"의 `stockout_outlook`, "값 모양"(글 목록과 정규식), "AI에게 주는 지시"의 원문
- `/src/lib/metrics/reorder.ts`와 `reorder.test.ts`
- `/src/lib/report/ai.ts`의 `stockoutOutlook`과 `ai.test.ts`
- `/src/app/api/report/comment/route.ts`의 `VALUE_SHAPE`와 `route.test.ts`
- `/src/services/gemini.ts`의 `SYSTEM_INSTRUCTION`과 `gemini.test.ts`

## 작업

테스트를 먼저 고치고 쓴다.

### 1. 품절 예상 일수 (`src/lib/metrics/reorder.ts`)

```ts
export function stockoutGapDays(row: Pick<ReorderRow, 'days_of_cover' | 'lead_time_days'>): number | null;
```

- 리드타임이나 소진 예상일이 `null`이면 `null`. 아니면 `max(리드타임 − ⌊소진 예상일⌋, 0)`.
- 소진 예상일은 반드시 내림한 값으로 뺀다. 이유: 화면의 소진 예상(`formatDays`)이 내림이라 `9일`·`40일`과 `31일`이 맞아야 한다.
- 테스트(`reorder.test.ts`): (소진 9.27, 리드타임 40) → 31, (9.99, 40) → 31, (0, 36) → 36, (0.5, 40) → 40, (40, 40) → 0, (40.5, 40) → 0, (50, 40) → 0, (0, 0) → 0, 소진 `null` → `null`, 리드타임 `null` → `null`.

### 2. AI 품절 전망 (`src/lib/report/ai.ts`)

`stockoutOutlook`이 `stockoutGapDays`를 쓰게 한다. 결과 글은 DATA_SPEC `stockout_outlook` ①~④ 그대로다.
- ①~③(`리드타임 없음`, `—`, `지금 품절`)의 순서와 글은 바꾸지 않는다.
- ④ 일수가 0보다 크면 `` `바로 발주해도 약 ${formatInt(일수)}일간 품절` ``, 0이면 `바로 발주하면 품절 전 입고`.

### 3. 라우트 검증 (`src/app/api/report/comment/route.ts`)

`VALUE_SHAPE`를 DATA_SPEC "값 모양"의 정규식과 같게 고친다(`바로 발주하면 품절 전 입고`, `바로 발주해도 약 <수>일간 품절`). 옛 글은 받지 않는다.

### 4. 시스템 지시 (`src/services/gemini.ts`)

`SYSTEM_INSTRUCTION`을 DATA_SPEC "AI에게 주는 지시"의 ```text 블록 원문과 글자 그대로 같게 고친다. 바뀐 곳은 번호 줄의 이유를 설명하는 줄과 `stockout_outlook이 "바로 발주해도 … 품절"이면` 줄이다.

### 5. 테스트

- `ai.test.ts`, `route.test.ts`, `gemini.test.ts`에서 품절 전망 문구를 새 문구로 바꾼다. 샘플 `OF-LAM20`의 `stockout_outlook`은 `바로 발주해도 약 31일간 품절`이다.
- 품절 전망과 관계없는 문장(예: `OF-LAM20을 오늘 발주해야 합니다.`)은 그대로 둔다. 이유: 코멘트 줄 정리 규칙의 테스트다.
- `route.test.ts`에 옛 문구 `오늘 발주해도 약 31일 품절`, `오늘 발주하면 품절 전 입고`가 든 요청은 400이라는 경우를 더한다.
- `ai.test.ts`의 숫자 확인·SKU 구분 테스트에 새 문구가 들어가게 한다: SKU `31`이 있어도 `약 31일간 품절`의 31은 SKU로 보지 않는다.

## Acceptance Criteria

```bash
npm run lint    # ESLint 에러 없음
npm run build   # 컴파일 에러 없음
npm run test    # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아래를 확인한다:
   - `git grep -n "오늘 발주해도\|오늘 발주하면" -- src`의 결과가 라우트의 400 테스트에만 있는가?
   - 일수 계산(`Math.floor`로 소진 예상일을 내려 빼는 식)이 `stockoutGapDays` 한 곳에만 있는가?
   - ARCHITECTURE.md 디렉토리 구조와 AGENTS.md CRITICAL 규칙을 어기지 않았는가?
3. 결과에 따라 `phases/16-clear-wording/index.json`의 step 0을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 3줄 요약(`summary.ts`)과 화면을 고치지 마라. 이유: step 2의 범위다.
- 추천 수량 규칙을 바꾸지 마라. 이유: step 1의 범위다.
- 문서(`docs/`, `README.md`)를 고치지 마라. 이유: 이 phase의 문서는 이미 이 브랜치에 반영돼 있다. 문서와 코드가 다르면 코드를 문서에 맞춘다.
- 기존 테스트를 지우거나 약하게 만들지 마라. 규칙이 바뀐 기대값만 새 규칙의 값으로 바꾼다.
