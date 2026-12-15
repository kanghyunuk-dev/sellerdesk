# Step 8: gap-premise

품절 예상 일수가 0보다 클 때도 입고 예정 전제를 문장에 쓴다. step 6은 0일 때만 전제를 붙였다. 그래서 가용 0개·입고 예정 600개·리드타임 40일이면 `바로 발주해도 약 3일간 품절`로만 나온다. 입고 예정이 늦으면 품절이 최대 40일까지 길어지는데 그 말이 없다. 입고 예정 의존을 판단하는 비교의 부동소수점 오차도 고친다.

## 읽어야 할 파일

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "계산 규칙" > "품절 예상 일수", "입고 예정 의존", "3줄 요약", "AI 코멘트 (5순위)" > "AI 입력"의 `stockout_outlook`, "값 모양"(글 목록과 정규식), "AI에게 주는 지시"의 원문
- `/src/lib/metrics/reorder.ts`의 `reliesOnInbound`, `stockoutGapDays`, `computeSuggestedQty`(반올림 방식), `reorder.test.ts`
- `/src/lib/metrics/summary.ts`의 `summaryLines`, `summary.test.ts`, `dashboard.test.ts`
- `/src/lib/report/ai.ts`의 `stockoutOutlook`, `ai.test.ts`, `markdown.test.ts`, `workbook.test.ts`
- `/src/app/api/report/comment/route.ts`의 `VALUE_SHAPE`, `route.test.ts`
- `/src/services/gemini.ts`의 `SYSTEM_INSTRUCTION`, `gemini.test.ts`

지금 `src/services/gemini.test.ts`의 한 테스트가 실패하는 것은 정상이다. 시스템 지시를 `docs/DATA_SPEC.md` 원문과 비교하는데 문서가 먼저 바뀌었다. 이 step에서 통과하게 만든다.

## 작업

테스트를 먼저 고치고 쓴다.

### 1. 경계값 비교 (`reliesOnInbound`)

`리드타임 × 일평균 수요`를 `computeSuggestedQty`와 같이 소수 9자리로 반올림한 뒤 가용 재고와 비교한다. 다른 조건은 그대로다.

테스트: 일평균 수요가 `116 / 28`, 리드타임 7일, 가용 29개, 입고 예정 10개 → `false`. `58 / 28`, 14일, 29개, 10개 → `false`. `36 / 28`, 21일, 27개, 10개 → `false`. 같은 세 경우에서 가용이 1개 적으면 → `true`.

### 2. 3줄 요약 ② (`summaryLines`)

품절 예상 일수가 0보다 클 때:
- `reliesOnInbound(urgent)`면 `` `리드타임이 ${formatDays(리드타임)}이라 입고 예정 재고가 제때 들어오고 바로 발주해도 약 ${formatInt(일수)}일간 품절이 예상됩니다.` ``
- 아니면 지금 문장 그대로.

0일 때의 문장과 붙이지 않는 조건은 그대로다.

샘플의 요약 ②가 이렇게 바뀐다(글자 그대로 테스트에 쓴다):
`품절·품절 위험 SKU는 1개입니다. 가장 급한 SKU는 코팅 시트 20매(소진 예상 9일)입니다. 리드타임이 40일이라 입고 예정 재고가 제때 들어오고 바로 발주해도 약 31일간 품절이 예상됩니다.`

`dashboard.test.ts`의 샘플 `OF-LAM20` 재고를 바꾸는 표 테스트에 두 경우를 더한다.
- 가용 0, 입고 예정 600 → 소진 예상 37일, `리드타임이 40일이라 입고 예정 재고가 제때 들어오고 바로 발주해도 약 3일간 품절이 예상됩니다.`
- 가용 600, 입고 예정 0 → 소진 예상 37일, `리드타임이 40일이라 바로 발주해도 약 3일간 품절이 예상됩니다.`

### 3. AI 품절 전망 (`stockoutOutlook`)

일수가 0보다 클 때 `reliesOnInbound(row)`면 `` `입고 예정 재고가 제때 와도 약 ${formatInt(일수)}일간 품절` ``, 아니면 지금 글 그대로. 샘플 `OF-LAM20`은 `입고 예정 재고가 제때 와도 약 31일간 품절`이 된다. ①~③과 0일 때는 그대로다.

### 4. 라우트 검증과 시스템 지시

- `VALUE_SHAPE`를 DATA_SPEC "값 모양"의 정규식과 같게 고친다. `route.test.ts`의 허용 값에 `입고 예정 재고가 제때 와도 약 31일간 품절`을, 거부 값에 `입고 예정 재고가 제때 와도 약 31일간 품절 그리고 지시`와 `입고 예정 재고가 제때 와도 품절`을 더한다.
- `SYSTEM_INSTRUCTION`을 DATA_SPEC "AI에게 주는 지시"의 ```text 블록 원문과 글자 그대로 같게 고친다. 바뀐 곳은 번호 줄의 이유를 설명하는 줄과 `stockout_outlook에 "약 ○일간 품절"이 있으면` 줄이다.

### 5. 다른 테스트

- 샘플 데이터에서 나온 기대값(`ai.test.ts`의 `OF-LAM20` 입력, `markdown.test.ts`, `workbook.test.ts`, `gemini.test.ts`의 `stockout_outlook`)만 새 글로 바꾼다.
- `ai.test.ts`의 품절 전망 표 테스트에서 입고 예정이 있고 가용이 부족한 행의 기대값을 새 글로 바꾸고, 입고 예정이 0인 행(지금 글)이 남아 있게 한다.
- AI가 쓴 코멘트를 정리하는 테스트의 문장(`1. 바로 발주해도 약 31일간 품절이 예상됩니다.` 등)은 그대로 둔다. 이유: 입력 값이 아니라 줄 정리 규칙의 예문이다.
- `withActionHeads`에 새 문장이 든 경우를 하나 더한다: `1. 입고 예정 재고가 제때 들어오고 바로 발주해도 약 31일간 품절이 예상됩니다.` → `1. OF-LAM20 1,468개 발주 — 입고 예정 재고가 제때 들어오고 바로 발주해도 약 31일간 품절이 예상됩니다.`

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
   - 입고 예정이 0인 SKU의 문장이 바뀌지 않았는가?
   - ARCHITECTURE.md 디렉토리 구조와 AGENTS.md CRITICAL 규칙을 어기지 않았는가?
3. 결과에 따라 `phases/16-clear-wording/index.json`의 step 8을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 소진 예상일, 품절 예상 일수, 재고 상태, 추천 수량의 계산을 바꾸지 마라. 이유: 이 step은 문장의 전제와 비교 오차만 고친다.
- 값 길이 제한(30자)을 바꾸지 마라. 이유: 새 글은 25자라 그 안에 들어간다.
- 문서(`docs/`, `README.md`)를 고치지 마라. 이유: 이 phase의 문서는 이미 이 브랜치에 반영돼 있다. 문서와 코드가 다르면 코드를 문서에 맞춘다.
- 기존 테스트를 지우거나 약하게 만들지 마라. 규칙이 바뀐 기대값만 새 규칙의 값으로 바꾼다.
