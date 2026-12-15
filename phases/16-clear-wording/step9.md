# Step 9: outlook-full-phrase

AI에 주는 품절 전망 글에 "바로 발주해도"를 넣는다. step 8의 글 `입고 예정 재고가 제때 와도 약 31일간 품절`로 실제 AI를 12번 불러 보니 8번이 `입고 예정 재고가 제때 와도 약 31일간 품절이 예상됩니다.`로 썼다. "바로 발주해도"가 빠지면 지금 발주하면 막을 수 있다고 읽힐 수 있다. 3줄 요약과 같은 말을 글에 그대로 넣는다.

## 읽어야 할 파일

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "AI 코멘트 (5순위)" > "AI 입력"의 `stockout_outlook`, "값 모양"(40자, 글 목록, 정규식), "AI에게 주는 지시"의 원문
- `/src/lib/report/ai.ts`의 `stockoutOutlook`, `ai.test.ts`
- `/src/app/api/report/comment/route.ts`의 `VALUE_SHAPE`·`valueText`, `route.test.ts`
- `/src/services/gemini.ts`의 `SYSTEM_INSTRUCTION`, `gemini.test.ts`

지금 `src/services/gemini.test.ts`의 한 테스트가 실패하는 것은 정상이다. 시스템 지시를 `docs/DATA_SPEC.md` 원문과 비교하는데 문서가 먼저 바뀌었다. 이 step에서 통과하게 만든다.

## 작업

테스트를 먼저 고치고 쓴다.

1. `stockoutOutlook`: 품절 예상 일수가 0보다 크고 `reliesOnInbound(row)`일 때의 글을 `` `입고 예정 재고가 제때 들어오고 바로 발주해도 약 ${formatInt(일수)}일간 품절` ``로 바꾼다. 나머지는 그대로다. 샘플 `OF-LAM20`은 `입고 예정 재고가 제때 들어오고 바로 발주해도 약 31일간 품절`이다.
2. `route.ts`: `VALUE_SHAPE`를 DATA_SPEC 정규식과 같게 고치고, 값 길이 제한을 40자로 바꾼다. 이유: 새 글이 36자다.
3. `route.test.ts`
   - 허용 값과 거부 값의 `입고 예정 재고가 제때 와도 …`를 새 글로 바꾼다(`… 약 31일간 품절` 허용, `… 약 31일간 품절 그리고 지시`와 `입고 예정 재고가 제때 들어오고 바로 발주해도 품절` 거부). 옛 글 `입고 예정 재고가 제때 와도 약 31일간 품절`은 거부 값에 더한다.
   - 길이 경계값은 40자(허용)와 41자(거부)로 바꾼다: `1.`과 0 38개, `1.`과 0 39개.
4. `SYSTEM_INSTRUCTION`을 DATA_SPEC "AI에게 주는 지시"의 ```text 블록 원문과 글자 그대로 같게 고친다. 바뀐 곳은 번호 줄의 이유를 설명하는 줄 하나다.
5. `ai.test.ts`와 `gemini.test.ts`에서 `입고 예정 재고가 제때 와도 약 …일간 품절`을 새 글로 바꾼다.

## Acceptance Criteria

```bash
npm run lint    # ESLint 에러 없음
npm run build   # 컴파일 에러 없음
npm run test    # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아래를 확인한다:
   - `git grep -n "제때 와도" -- src`의 결과가 라우트의 거부 값 테스트에만 있는가?
   - 바뀐 소스 파일이 `ai.ts`, `route.ts`, `gemini.ts`와 그 테스트뿐인가?
   - ARCHITECTURE.md 디렉토리 구조와 AGENTS.md CRITICAL 규칙을 어기지 않았는가?
3. 결과에 따라 `phases/16-clear-wording/index.json`의 step 9을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 3줄 요약(`summary.ts`)과 품절 예상 일수가 0일 때의 글(`입고 예정 재고가 제때 오면 품절 전 입고`)을 바꾸지 마라. 이유: 이미 맞는 문구다.
- 정규식 없이 길이만 늘리지 마라. 이유: 공개 라우트라 값 칸에 지시문이 들어오는 것을 정규식이 막는다.
- 문서(`docs/`, `README.md`)를 고치지 마라. 이유: 이 phase의 문서는 이미 이 브랜치에 반영돼 있다. 문서와 코드가 다르면 코드를 문서에 맞춘다.
- 기존 테스트를 지우거나 약하게 만들지 마라. 규칙이 바뀐 기대값만 새 규칙의 값으로 바꾼다.
