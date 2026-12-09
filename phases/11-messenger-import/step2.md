# Step 2: euc-kr

CSV를 UTF-8로 엄격하게 읽다가 실패하면 EUC-KR로 다시 읽는다. 엑셀의 "CSV (쉼표로 분리)"로 저장한 한글 파일이 깨지지 않게 하려는 것이다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/DATA_SPEC.md`의 "입력 검증" 표의 "인코딩" 행
- `/docs/ARCHITECTURE.md`의 "테스트" 표의 "가져오기" 행 (EUC-KR 바이트를 테스트에 직접 적는다)
- `/src/lib/import/read.ts`와 `/src/lib/import/read.test.ts`

## 작업

테스트를 먼저 쓴 뒤 구현한다.

### `src/lib/import/read.ts`

- 지금은 `new TextDecoder('utf-8').decode(bytes)`로 읽는다(잘못된 바이트는 대체 문자로 바뀐다).
- 바이트를 글로 바꾸는 부분을 다음처럼 바꾼다:
  1. `new TextDecoder('utf-8', { fatal: true })`로 읽는다. 성공하면 그 글을 쓴다.
  2. 예외가 나면 `new TextDecoder('euc-kr')`로 다시 읽는다.
  3. 어느 쪽이든 맨 앞 BOM(`﻿`)은 지금처럼 지운다.
- 나머지(헤더 판별, 값 검사, 오류 문구)는 그대로다. `importFile`은 지금처럼 예외를 던지지 않는다.
- 결과에 인코딩 필드를 더하지 않는다(`ImportResult` 모양은 그대로).

### 테스트 (`src/lib/import/read.test.ts`)

- EUC-KR 상품 마스터: 헤더 줄과 데이터 한 줄을 ASCII로 쓰되 `name` 칸만 EUC-KR 바이트 `'상품'` = `0xBB, 0xF3, 0xC7, 0xB0`으로 넣은 `Uint8Array`를 만든다(바이트를 테스트에 직접 적는다. 인코더 라이브러리를 쓰지 않는다). `importFile` 결과가 `kind: 'products'`, 오류 0건, `rows[0].name === '상품'`.
- UTF-8 한글(BOM 있음·없음)은 지금처럼 UTF-8로 읽힌다(기존 테스트 유지, `'상품'` 한 건 확인 추가).
- UTF-8로 잘못된 바이트가 EUC-KR로도 뜻이 없는 경우에도 예외 없이 결과 객체를 돌려준다(예: 헤더가 깨져 `file_error`가 "빈 양식과 열 이름을 맞춰 주세요").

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
   - ADR 기술 스택을 벗어나지 않았는가? (새 의존성 없음. `TextDecoder`는 브라우저와 Node에 내장)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib/import/`는 예외를 던지지 않는다)
3. 결과에 따라 `phases/11-messenger-import/index.json`의 step 2를 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `iconv-lite`나 `encoding-japanese` 같은 인코딩 라이브러리를 설치하지 마라. 이유: `TextDecoder('euc-kr')`가 브라우저와 Node에 내장돼 있다.
- 인코딩을 추측하는 다른 규칙(바이트 통계, BOM 없는 UTF-16 등)을 더하지 마라. 이유: 문서는 UTF-8 실패 → EUC-KR 한 가지만 정했다.
- 파일 오류 문구를 바꾸지 마라. 이유: 화면과 문서가 같은 문구를 쓴다.
- 기존 테스트를 깨뜨리지 마라.
