# Step 0: summary-wording

글자 다듬기 세 가지를 한다: 3줄 요약 ③ 문장, 완성된 주가 없을 때의 페이지 부제, 메신저용 글의 줄 구분 처리.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "계산 규칙" 표의 "3줄 요약" 행(③의 네 가지 문장)과 "메신저용 글 (`toMarkdown`, 6순위)" 절(줄 구분 문자 규칙)
- `/docs/DESIGN.md`의 "페이지 머리" 절(완성된 주가 없을 때의 부제)
- `/src/lib/metrics/summary.ts`와 `/src/lib/metrics/summary.test.ts`
- `/src/components/PageHeader.tsx`와 `/src/components/PageHeader.test.tsx`
- `/src/lib/report/markdown.ts`와 `/src/lib/report/markdown.test.ts`
- `/src/lib/import/read.test.ts` (테스트 이름 하나를 고친다)
- 부제·3줄 요약 문장을 확인하는 다른 테스트: `grep -rn "없음입니다\|완성 주\|광고 손실 SKU" src`

## 작업

테스트를 먼저 고치거나 더한 뒤 구현한다.

### 1. 3줄 요약 ③ (`src/lib/metrics/summary.ts`의 `summaryLines`)

DATA_SPEC대로 네 경우의 문장을 만든다(n, m은 개수):

| 광고 손실 | 쿠팡 미납 | 문장 |
|---|---|---|
| n > 0 | m > 0 | `광고 손실 SKU는 n개, 쿠팡 미납은 m건입니다.` |
| n > 0 | 0 | `광고 손실 SKU는 n개이고, 쿠팡 미납은 없습니다.` |
| 0 | m > 0 | `광고 손실 SKU는 없고, 쿠팡 미납은 m건입니다.` |
| 0 | 0 | `광고 손실 SKU와 쿠팡 미납은 없습니다.` (지금과 같다) |

- 개수는 `formatInt`로 쓴다(천 단위 쉼표).
- `summary.test.ts`의 기대 문장을 새 문장으로 바꾼다(네 경우 모두). 다른 테스트(예: 리포트 페이지, 엑셀, 메신저 글)가 옛 문장을 직접 적었으면 새 문장으로 바꾼다. 샘플은 둘 다 1이라 `광고 손실 SKU는 1개, 쿠팡 미납은 1건입니다.`가 된다.

### 2. 완성된 주가 없을 때의 부제 (`src/components/PageHeader.tsx`의 `periodSubtitle`)

- `base_date === null` → 지금처럼 `null`(부제 없음).
- `report === null` → `기준일 ${base_date} · 완성된 주 없음`. 직전 완성 주 날짜(`week`)를 쓰지 않는다. 이유: 그 주에 데이터가 없어서 본문이 "완성된 주가 없습니다"인데 부제가 그 주를 직전 완성 주라고 하면 어긋난다.
- 리포트가 있을 때는 지금과 같다(`기준일 … · 직전 완성 주 … · 전주 …와 비교` 또는 `· 전주 데이터 없음`).
- `PageHeader.test.tsx`에 `report === null`이고 `week`가 있는 경우를 더한다.

### 3. 메신저용 글의 줄 구분 처리 (`src/lib/report/markdown.ts`)

- 지금 `singleLine`은 `\r`·`\n`이 든 공백 묶음만 공백 하나로 바꾼다. DATA_SPEC대로 U+0085, U+2028, U+2029, `\v`, `\f`도 줄 구분 문자로 본다.
- 결정할 일 줄을 만들 때 상품명·SKU·`text`를 각각 먼저 한 줄로 만들고 앞뒤 공백을 지운 뒤 조합한다. 그래서 `'코팅 시트\n'` → `- 발주 · 코팅 시트(OF-LAM20): …`(괄호 앞 공백 없음). 결론, 3줄 요약 각 줄, 경고 각 줄도 한 줄로 만든 뒤 앞뒤 공백을 지운다.
- AI 코멘트는 바꾸지 않는다(5순위).
- 테스트: 상품명 `'코팅 시트'` → `코팅 시트`, `'코팅 시트\n'` → `코팅 시트(<SKU>)`, 결론 끝의 `'\n'`이 1행에 공백으로 남지 않는다.

### 4. 테스트 이름 (`src/lib/import/read.test.ts`)

- 이름이 "EUC-KR로 다시 읽어도 필수 열 이름이 깨져 있으면…"인 테스트는 `0xFF` 때문에 UTF-8·EUC-KR 엄격 읽기가 모두 실패해 마지막 UTF-8(대체 문자) 경로를 탄다. 실제 경로에 맞게 이름을 바꾼다(예: "UTF-8과 EUC-KR 모두 읽지 못하면 대체 문자로 읽고 열 이름이 깨져 있으면 …"). 검사 내용은 바꾸지 않는다.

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
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib/**`에서 react·next import 금지)
3. 결과에 따라 `phases/12-mobile-polish/index.json`의 step 0을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 3줄 요약 ①·②와 리포트 결론 문장을 바꾸지 마라. 이유: 이번 범위는 ③뿐이다.
- 부제를 페이지마다 따로 만들지 마라. `periodSubtitle` 하나를 고친다. 이유: UX_GUIDE "일관성"(기간 부제는 모든 화면에서 같은 함수).
- AI 코멘트 처리를 바꾸지 마라. 이유: 5순위 범위다.
- 기존 테스트를 지우거나 약하게 만들지 마라. 옛 문장을 새 문장으로 바꾸는 것만 한다.
