# Step 3: duplicate-sku

상품 마스터에서 같은 SKU가 다시 나오면 뒤의 행을 오류 행으로 뺀다. 판매 파일 헤더가 틀려 상품 마스터로 잘못 판별된 경우에도 사용자가 알 수 있게 하려는 것이다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "입력 검증" 표의 "오류 행", "중복 SKU (6순위)", "반영" 행
- `/docs/ARCHITECTURE.md`의 "오류 처리" 표의 "가져오기" 행 (`message`에는 행 번호를 넣지 않고 화면이 `n행: `을 붙인다)
- `/src/lib/import/read.ts`와 `/src/lib/import/read.test.ts` (이전 step에서 디코딩을 바꿨다)
- `/src/lib/import/schema.ts` (상품 마스터 컬럼)

## 작업

테스트를 먼저 쓴 뒤 구현한다.

### `src/lib/import/read.ts`

- `kind === 'products'`일 때만, 값 검사를 통과한 행의 `sku`를 처음 나온 행 번호와 함께 `Map`에 기억한다.
- 값 검사를 통과한 행인데 같은 `sku`가 이미 있으면 그 행을 `rows`에 넣지 않고 `errors`에 `{ row: <이 행 번호>, message: 'sku 값이 <먼저 나온 행 번호>행과 겹칩니다' }`를 더한다.
- `sku`는 값 검사에서 이미 앞뒤 공백을 지운 값이다. 대소문자는 구분한다(`ab-1`과 `AB-1`은 다르다).
- 값 오류가 있는 행은 지금처럼 값 오류만 내고, 겹침을 따지지 않으며 `Map`에도 넣지 않는다.
- 행 번호는 지금 오류 행과 같은 엑셀 행 번호(헤더 = 1행)다.
- 반영 규칙은 그대로다: 겹친 행만 빠지고 나머지 행은 반영한다. 행이 모두 오류면 지금처럼 "올바른 데이터 행이 없습니다".
- 다른 종류(판매, 광고, 정산, 재고, 쿠팡 발주)는 바꾸지 않는다.

### 테스트 (`src/lib/import/read.test.ts`)

- 상품 마스터 2·3·4행 중 4행이 2행과 같은 SKU → `rows` 2개(2·3행), `errors`가 `[{ row: 4, message: 'sku 값이 2행과 겹칩니다' }]`, `file_error`는 `null`.
- 같은 SKU가 세 번 → 뒤의 두 행 모두 먼저 나온 행 번호를 가리킨다.
- `' A-1 '`과 `'A-1'` → 겹친다. `'a-1'`과 `'A-1'` → 겹치지 않는다.
- 2행이 값 오류(예: `amazon_referral_rate` `abc`)이고 3행이 같은 SKU의 정상 행 → 2행은 값 오류, 3행은 반영(겹침 아님).
- 빈 줄이 사이에 있어도 행 번호가 엑셀 행 번호다.
- 아마존 판매 파일에 같은 SKU가 여러 행 → 오류 없이 모두 반영(기존 동작 유지).
- 샘플 상품 마스터 왕복(`toCsv` → `importFile`)은 오류 0건 그대로다.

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
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (사용자 값을 키로 쓰는 집계는 `Map`, `src/lib/import/`는 예외를 던지지 않는다)
3. 결과에 따라 `phases/11-messenger-import/index.json`의 step 3을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 겹친 SKU 때문에 파일 전체를 반영하지 않는 규칙을 만들지 마라. 이유: 문서는 뒤의 행만 오류로 빼고 나머지는 반영한다고 정했다.
- 객체(`{}`)를 SKU 키 저장소로 쓰지 마라. 이유: `__proto__` 같은 SKU에서 깨진다(AGENTS.md CRITICAL).
- 다른 종류의 파일에 중복 검사를 더하지 마라. 이유: 판매·재고 등은 같은 SKU가 여러 행인 것이 정상이다.
- `applyImport`와 화면 코드는 바꾸지 마라. 이유: 오류 행은 이미 결과 카드에 `n행: 사유`로 나온다.
- 기존 테스트를 깨뜨리지 마라.
