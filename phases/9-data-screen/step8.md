# Step 8: review-fixes

리뷰와 브라우저 확인에서 나온 문제 4개를 고친다. 문서는 이 브랜치에서 이미 고쳤다(ARCHITECTURE "상태 관리"·"오류 처리", DATA_SPEC "파일" 행, UX_GUIDE 데이터 화면 절, BROWSER_TESTING S11-3).

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/ARCHITECTURE.md`의 "상태 관리", "오류 처리" 절
- `/docs/DATA_SPEC.md`의 "가져오기 규칙" 표의 "파일" 행
- `/docs/UX_GUIDE.md`의 "데이터 화면"([내 데이터 지우기]) 항목
- `/docs/BROWSER_TESTING.md`의 S11-3
- `/src/components/DataProvider.tsx`와 테스트
- `/src/components/UploadPanel.tsx`와 테스트
- `/src/components/ResetDataButton.tsx`와 테스트
- `/src/app/data/page.tsx`와 테스트
- `/src/lib/import/read.ts`와 테스트 (`FILE_ERRORS`)

## 작업

항목마다 테스트를 먼저 고치거나 더한 뒤 구현한다.

### 1. 저장 실패 띠를 내린다 (`src/components/DataProvider.tsx`)

지금은 `storageError`가 한 번 `true`가 되면 다시 `false`가 되지 않는다. 그래서 뒤의 저장이 성공해도, 샘플로 돌아가도 "브라우저에 저장할 수 없어 새로고침하면 사라집니다"가 남는다.

- `upload`와 `updateSettings`에서 `save()`가 `true`를 돌려주면 `storageError`를 `false`로 한다. `false`면 지금처럼 `true`로 한다.
- `reset()`이 끝나 샘플로 돌아가면 `storageError`를 `false`로 한다. 샘플 모드는 저장하지 않으므로 이 띠가 필요 없다.
- 테스트: `save`가 `false` → `true` 순서로 돌려줄 때 두 번째 업로드 뒤 `storageError`가 `false`이다. 설정 저장도 같다. `storageError`가 `true`인 상태에서 `reset` 뒤 `false`이다. 기존 `reset` 테스트에서 "`storageError`는 그대로"를 기대하는 부분이 있으면 이 규칙으로 바꾼다(ARCHITECTURE가 바뀌었다).

### 2. 지운 뒤 업로드 결과를 지우고 포커스를 옮긴다

지금은 [지우기] 뒤에도 `UploadPanel`의 결과(요약 줄 "n개 파일을 반영했습니다 …"와 결과 카드)가 남아, 샘플로 돌아왔는데 파일이 반영된 것처럼 보인다. 또 [지우기] 버튼이 사라지면서 키보드 포커스가 `body`로 떨어진다.

- `mode`가 `'user'`에서 `'sample'`로 바뀌면(= [내 데이터 지우기]가 끝났을 때) `UploadPanel`의 결과를 지운다(`results`를 `null`로). `'sample'`에서 `'user'`로 바뀔 때(첫 업로드)는 결과를 지우지 않는다.
- 같은 때 키보드 포커스를 [파일 선택] 버튼으로 옮긴다. 다만 그 순간 포커스가 다른 입력 요소에 있으면(사용자가 이미 다른 곳을 눌렀으면) 옮기지 않는다. `document.activeElement`가 `body`거나 `null`일 때만 옮기면 된다.
- 구현 위치는 재량이다(예: `UploadPanel`이 이전 `mode`를 기억해 렌더링 중에 결과를 지우고, `useEffect`에서 포커스를 옮김). `DataProvider`의 계약(`DataContextValue`)은 바꾸지 않는다.
- 테스트(`UploadPanel.test.tsx`): mock `useData`의 `mode`를 `'user'`로 두고 결과를 띄운 뒤 `'sample'`로 바꿔 다시 렌더링하면 요약 줄과 결과 카드가 사라지고 [파일 선택]에 포커스가 있다. `'sample'`에서 업로드한 뒤 `'user'`로 바뀌어도 결과는 남는다.

### 3. 파일을 읽지 못했을 때의 문구 (`src/lib/import/read.ts`, `src/components/DataProvider.tsx`)

지금은 `file.arrayBuffer()`가 실패하면 "엑셀 파일은 'CSV UTF-8'로 저장해 올려 주세요"를 보여 준다. CSV를 고른 뒤 파일을 옮기거나 지운 경우라 맞지 않는 안내다.

- `FILE_ERRORS`에 `readFailed: '파일을 읽지 못했습니다. 다시 올려 주세요'`를 더한다(DATA_SPEC "파일" 행).
- `DataProvider`의 파일 읽기 실패는 `FILE_ERRORS.readFailed`로 돌려준다. `kind`는 `null`, `rows`·`errors`는 빈 배열 그대로다.
- 테스트: `read.test.ts`에 `FILE_ERRORS.readFailed` 문구를 확인하는 기대값을 더한다(이미 `FILE_ERRORS` 문구를 확인하는 테스트가 있으면 거기에). `DataProvider.test.tsx`에서 `arrayBuffer`가 거부되는 파일의 결과가 `readFailed`이다(기존 테스트가 `notCsv`를 기대하면 바꾼다).

### 4. 확인

- `src/app/data/page.test.tsx`에 지운 뒤의 흐름을 더해도 된다(필수 아님).

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·새 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (새 파일 없음)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (`src/lib/import/`는 예외를 던지지 않음)
3. 결과에 따라 `phases/9-data-screen/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `DataContextValue`의 필드를 더하거나 빼지 마라. 이유: ARCHITECTURE의 `useData()` 계약이고 다른 화면 테스트의 mock 값이 이 모양을 쓴다.
- `src/lib/store.ts`를 고치지 마라(`clear()`의 반환 타입 포함). 이유: 이번 범위가 아니고 저장 계약을 바꾸는 일이다.
- 끌어 놓기 처리(`dragOver`·`drop`)를 바꾸지 마라. 이유: 읽는 중에 끌어 놓은 파일을 무시하는 문제는 이번에 고치지 않기로 했다. `preventDefault`를 빼면 브라우저가 파일을 열어 화면을 떠난다.
- 위 4개 말고 다른 동작이나 문구를 바꾸지 마라. 이유: 브라우저 확인(S7~S11)을 이미 통과한 동작이다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 이 브랜치에서 고쳤고, 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라. 위에서 바꾸라고 한 기대값(`storageError` 유지, `notCsv`)만 새 규칙으로 바꾼다.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).
