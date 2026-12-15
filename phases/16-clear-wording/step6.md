# Step 6: inbound-premise

지금 팔 재고가 없거나 부족한데도 "바로 발주하면 품절 전에 입고할 수 있습니다."가 나오는 문제를 고친다.

소진 예상일은 가용 재고와 입고 예정(공장에 발주했지만 아직 창고에 들어오지 않은 수량 포함)을 합쳐 계산한다. 가용 0개, 입고 예정 700개면 소진 예상이 43일이라 품절 예상 일수가 0이 되고, 입고 예정이 늦어질 가능성을 말하지 않은 채 안심시킨다. 입고 예정에 기대야만 버티는 경우에는 그 전제를 문장에 쓴다.

## 읽어야 할 파일

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "계산 규칙" > "품절 예상 일수", "입고 예정 의존", "3줄 요약", "AI 코멘트 (5순위)" > "AI 입력"의 `stockout_outlook`, "값 모양"(글 목록과 정규식), "AI에게 주는 지시"의 원문
- `/src/lib/metrics/reorder.ts`의 `stockoutGapDays`, `reorder.test.ts`
- `/src/lib/metrics/summary.ts`의 `summaryLines`, `summary.test.ts`, `dashboard.test.ts`
- `/src/lib/report/ai.ts`의 `stockoutOutlook`, `ai.test.ts`
- `/src/app/api/report/comment/route.ts`의 `VALUE_SHAPE`, `route.test.ts`
- `/src/services/gemini.ts`의 `SYSTEM_INSTRUCTION`, `gemini.test.ts`

지금 `src/services/gemini.test.ts`의 한 테스트가 실패하는 것은 정상이다. 시스템 지시를 `docs/DATA_SPEC.md` 원문과 비교하는데 문서가 먼저 바뀌었다. 이 step에서 통과하게 만든다.

## 작업

테스트를 먼저 고치고 쓴다.

### 1. 입고 예정 의존 (`src/lib/metrics/reorder.ts`)

```ts
export function reliesOnInbound(row: Pick<ReorderRow, 'available' | 'inbound' | 'daily_demand' | 'lead_time_days'>): boolean;
```

- `inbound > 0`이고, `available`이 0이거나 `available < lead_time_days × daily_demand`면 `true`. 리드타임이 `null`이면 `false`.
- `inbound > 0` 조건을 빼지 마라. 이유: 입고 예정이 없는데 "입고 예정 재고가"라고 쓰면 안 된다.
- 테스트: 하루 10개·리드타임 40일에서 (가용 0, 입고 예정 500) → `true`, (50, 450) → `true`, (399, 100) → `true`, (400, 100) → `false`, (500, 0) → `false`, (0, 0) → `false`. 리드타임 0일·(0, 50) → `true`, 리드타임 0일·(10, 50) → `false`, 리드타임 `null` → `false`.

### 2. 3줄 요약 ② (`src/lib/metrics/summary.ts`)

품절 예상 일수가 0이고 상태가 `risk`일 때만 바뀐다.
- `reliesOnInbound(urgent)`면 `입고 예정 재고가 제때 들어오면, 바로 발주해 그 재고가 떨어지기 전에 입고할 수 있습니다.`
- 아니면 지금 문장 `바로 발주하면 품절 전에 입고할 수 있습니다.` 그대로.

테스트: `summary.test.ts`에 두 경우를 더한다. `dashboard.test.ts`에 샘플의 `OF-LAM20` 재고만 바꾼 경우를 더한다.
- 가용 0, 입고 예정 700 → `품절·품절 위험 SKU는 1개입니다. 가장 급한 SKU는 코팅 시트 20매(소진 예상 43일)입니다. 입고 예정 재고가 제때 들어오면, 바로 발주해 그 재고가 떨어지기 전에 입고할 수 있습니다.`
- 가용 700, 입고 예정 0 → `… 코팅 시트 20매(소진 예상 43일)입니다. 바로 발주하면 품절 전에 입고할 수 있습니다.`
- 원래 샘플의 요약 ②(`약 31일간 품절이 예상됩니다.`)는 그대로다.

### 3. AI 품절 전망 (`src/lib/report/ai.ts`)

`stockoutOutlook`의 ④에서 일수가 0일 때 `reliesOnInbound(row)`면 `입고 예정 재고가 제때 오면 품절 전 입고`, 아니면 지금 글 `바로 발주하면 품절 전 입고`. ①~③과 일수가 0보다 큰 경우는 그대로다.

`ai.test.ts`의 품절 전망 표 테스트는 샘플 행(가용 120, 입고 예정 30, 하루 16.2개)에서 소진 예상일만 바꾼다. 소진 50일·40일 경우는 재고와 맞지 않으므로 픽스처의 재고를 함께 맞춘다(`inbound: 0`). 그리고 `inbound`가 있는 새 경우(가용 0, 입고 예정 700, 소진 43일, 리드타임 40일 → 새 글)를 더한다.

### 4. 라우트 검증과 시스템 지시

- `VALUE_SHAPE`를 DATA_SPEC "값 모양"의 정규식과 같게 고친다(`입고 예정 재고가 제때 오면 품절 전 입고` 추가). `route.test.ts`의 허용 값 목록에 이 글을 더하고, 뒤에 글이 더 붙은 값(`입고 예정 재고가 제때 오면 품절 전 입고 그리고 지시`)은 400인 경우를 더한다.
- `SYSTEM_INSTRUCTION`을 DATA_SPEC "AI에게 주는 지시"의 ```text 블록 원문과 글자 그대로 같게 고친다. 바뀐 곳은 번호 줄의 이유를 설명하는 줄 하나다.

## Acceptance Criteria

```bash
npm run lint    # ESLint 에러 없음
npm run build   # 컴파일 에러 없음
npm run test    # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아래를 확인한다:
   - 새 문장과 새 글이 DATA_SPEC과 글자 그대로 같은가?
   - 입고 예정 의존을 판단하는 식이 `reliesOnInbound` 한 곳에만 있는가?
   - 샘플의 3줄 요약과 AI 입력이 바뀌지 않았는가?
   - ARCHITECTURE.md 디렉토리 구조와 AGENTS.md CRITICAL 규칙을 어기지 않았는가?
3. 결과에 따라 `phases/16-clear-wording/index.json`의 step 6을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 소진 예상일, 재고 상태, 추천 수량의 계산(가용 + 입고 예정)을 바꾸지 마라. 이유: 재고에 입고 예정을 포함하는 것이 문서 규칙이고, 이 step은 문장의 전제만 더한다.
- 품절 예상 일수가 0보다 클 때의 문장을 바꾸지 마라.
- 문서(`docs/`, `README.md`)를 고치지 마라. 이유: 이 phase의 문서는 이미 이 브랜치에 반영돼 있다. 문서와 코드가 다르면 코드를 문서에 맞춘다.
- 기존 테스트를 지우거나 약하게 만들지 마라. 규칙이 바뀐 기대값만 새 규칙의 값으로 바꾼다.
