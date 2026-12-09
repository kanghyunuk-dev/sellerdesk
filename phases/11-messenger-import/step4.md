# Step 4: review-fixes

리뷰에서 나온 사소한 문제 세 가지를 고친다. 아래 항목만 고치고 동작을 넓히지 않는다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "입력 검증" 표의 "인코딩" 행과 "메신저용 글 (`toMarkdown`, 6순위)" 절 (이번에 고친 문장이 있다)
- `/src/lib/import/read.ts`와 `/src/lib/import/read.test.ts`
- `/src/lib/report/markdown.ts`와 `/src/lib/report/markdown.test.ts`
- `/src/components/MessengerText.tsx`와 `/src/components/MessengerText.test.tsx`
- `/src/components/UploadPanel.tsx` (prop이 바뀔 때 상태를 렌더링 중에 되돌리는 기존 예: `previousMode`)

## 작업

테스트를 먼저 고치거나 더한 뒤 구현을 고친다.

### 1. UTF-8에 잘못된 바이트 하나가 섞이면 파일 전체가 EUC-KR로 깨지는 문제 (`src/lib/import/read.ts`)

- 지금: UTF-8 엄격 → 실패하면 `new TextDecoder('euc-kr')`(엄격하지 않음). UTF-8 한글 파일에 잘못된 바이트(`0xFF` 등)가 하나만 있어도 파일 전체를 EUC-KR로 읽어 한글이 모두 깨진다.
- 고칠 것: 다음 순서로 읽는다.
  1. `new TextDecoder('utf-8', { fatal: true })` → 성공하면 사용
  2. 실패하면 `new TextDecoder('euc-kr', { fatal: true })` → 성공하면 사용
  3. 둘 다 실패하면 `new TextDecoder('utf-8')`(엄격하지 않음, 지금까지의 동작)로 읽는다. 읽지 못한 바이트만 `�`가 된다.
- 맨 앞 BOM 제거, 예외를 던지지 않는 것은 그대로다.
- 테스트(`read.test.ts`)를 더한다:
  - UTF-8 상품 마스터에서 첫 행 `name`을 UTF-8 `'상품'` 바이트(`0xEC, 0x83, 0x81, 0xED, 0x92, 0x88`)로, 둘째 행 `name`을 `'상품'` 바이트 뒤에 `0xFF` 하나를 붙여 만든다 → 첫 행 `name === '상품'`, 둘째 행 `name === '상품�'`.
  - 기존 EUC-KR 테스트(`0xBB, 0xF3, 0xC7, 0xB0` → `'상품'`)는 그대로 통과한다.

### 2. 메신저용 글의 한 줄 안에 줄바꿈이 들어가 목록이 깨지는 문제 (`src/lib/report/markdown.ts`)

- 결론(1행), 3줄 요약 각 줄, 결정할 일 각 줄(상품명·SKU·`text` 포함), 경고 각 줄의 글 안에 줄바꿈(`\r`, `\n`)이 있으면 그 줄바꿈과 앞뒤 공백을 공백 하나로 바꾼다. 예: 상품명 `'코팅\n 시트'` → `코팅 시트`.
- AI 코멘트는 바꾸지 않는다(지금처럼 `trim()`만). DATA_SPEC은 5순위에서 정한다고 적었다.
- 사용자 값 안의 `#`, `|`, `**` 글자는 지우지 않는다.
- 테스트(`markdown.test.ts`)를 더한다:
  - 결정할 일 항목의 상품명이 `'코팅\n시트'` → 그 줄이 `- 발주 · 코팅 시트(<SKU>): …` 한 줄이고, 글 전체에서 `- `나 `[`로 시작하지 않는 비어 있지 않은 줄은 1·2행뿐이다.
  - 경고 `'A\r\nB'` → `- A B`.

### 3. 글이 바뀌어도 복사 결과 표시가 남는 문제 (`src/components/MessengerText.tsx`)

- 지금은 복사 실패 문구나 "복사했습니다"가 `text`가 바뀐 뒤에도 남는다.
- 고칠 것: `text`가 바뀌면 상태를 `idle`로 되돌리고 남은 타이머를 정리한다. 진행 중이던 복사의 결과도 무시한다(지금의 `copyAttempt` 방식과 같게). `useEffect` 안에서 `setState`를 부르는 방식은 lint(`react-hooks/set-state-in-effect`)에 걸릴 수 있으니, `UploadPanel`처럼 렌더링 중에 이전 값과 비교해 되돌리는 방식이나 페이지에서 `key`를 주는 방식 중 하나를 쓴다.
- 테스트(`MessengerText.test.tsx`)를 더한다: 복사 실패로 경고가 보이는 상태에서 다른 `text`로 다시 렌더링하면 경고가 사라지고 버튼이 "복사"다.

## Acceptance Criteria

```bash
npm run lint    # ESLint 에러 없음
npm run build   # 컴파일 에러 없음
npm run test    # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가?
   - ADR 기술 스택을 벗어나지 않았는가? (새 의존성 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib/import/`는 예외를 던지지 않는다, `src/lib/**`에서 react·next import 금지)
3. 결과에 따라 `phases/11-messenger-import/index.json`의 step 4를 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 인코딩 라이브러리를 설치하거나 바이트 통계로 인코딩을 추측하지 마라. 이유: 문서는 UTF-8 → EUC-KR → UTF-8(대체 문자) 순서만 정했다.
- AI 코멘트 처리와 `DataProvider`를 바꾸지 마라. 이유: 5순위 범위다.
- 사용자 값에서 `#`, `|`, `**` 글자를 지우지 마라. 이유: 상품명에 들어 있을 수 있는 정상 글자다.
- 중복 SKU 규칙과 다른 import 규칙을 바꾸지 마라.
- 기존 테스트를 지우거나 약하게 만들지 마라.
