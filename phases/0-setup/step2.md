# Step 2: review-fixes

PR 리뷰에서 나온 사소한 문제를 고친다. 대상은 `src/lib`의 react·next import 금지 규칙(ESLint)과 그 테스트뿐이다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 현재 설정과 테스트를 파악하라:

- `/AGENTS.md` (아키텍처 규칙: `src/lib/**`에서는 react와 next를 import하지 않는다, ESLint로 강제)
- `/docs/ARCHITECTURE.md` (패턴 표의 첫 줄)
- `/eslint.config.mjs`
- `/src/lib/boundary.test.ts`
- `/vitest.config.mts`

## 작업

### 1. 동적 `import()`도 막는다 (`eslint.config.mjs`)

지금 규칙은 `no-restricted-imports`라서 정적 `import`/`export ... from`만 검사한다. `src/lib` 파일에서 `await import('react')`를 쓰면 lint가 통과한다. (`require('react')`는 `@typescript-eslint/no-require-imports`가 이미 오류로 막는다.)

- 기존 `src/lib/**/*.{ts,tsx}` 블록에 `no-restricted-syntax` 규칙을 더해, 모듈 이름이 `react`, `react-dom`, `next`이거나 그 하위 경로(`react/…`, `react-dom/…`, `next/…`)인 `ImportExpression`을 오류로 만든다. 메시지는 기존 `libImportMessage`를 쓴다.
- 다른 모듈의 동적 import는 허용해야 한다. 이유: 4-weekly-report에서 `src/lib/report/workbook.ts`가 `await import('exceljs')`를 쓴다.
- `react-dom`이 `react`의 하위 경로처럼 잘못 걸리거나, `reactive` 같은 다른 이름이 걸리지 않게 이름 경계를 정확히 맞춘다.
- 참고: `no-restricted-syntax`의 selector(esquery) 정규식 안에는 `/`를 그대로 쓸 수 없다. `\\x2F` 같은 이스케이프를 쓰거나, 이름이 정확히 같은 경우와 하위 경로인 경우를 selector 두 개로 나눈다.
- 기존 `no-restricted-imports` 설정은 그대로 둔다.

### 2. 경계 테스트 보강 (`src/lib/boundary.test.ts`)

기존 4개 케이스는 그대로 두고 아래를 더한다. 모두 `lintText(code, { filePath })`로 확인하고 실제 파일은 만들지 않는다.

- `filePath: 'src/lib/__boundary__.ts'`
  - `import { notFound } from 'next';` → `no-restricted-imports` 오류
  - `import { jsx } from 'react/jsx-runtime';` → `no-restricted-imports` 오류
  - `export const load = () => import('react');` → `no-restricted-syntax` 오류
  - `export const load = () => import('next/navigation');` → `no-restricted-syntax` 오류
  - `export const load = () => import('react-dom');` → `no-restricted-syntax` 오류
  - `export const load = () => import('exceljs');` → `no-restricted-syntax` 오류가 없다
  - `export const r = require('react');` → severity 2 오류가 하나 이상 있다
- `filePath: 'src/lib/__boundary__.tsx'`, 코드 `import { useState } from 'react';` → `no-restricted-imports` 오류 (규칙의 `*.{ts,tsx}` glob 확인)
- `filePath: 'src/components/__boundary__.tsx'`, 코드 `export const load = () => import('react');` → `no-restricted-syntax` 오류가 없다

### 3. 테스트 timeout (`src/lib/boundary.test.ts`)

`new ESLint()`는 첫 `lintText` 때 eslint-config-next와 typescript-eslint 설정을 모두 읽는다. 느린 CI 러너에서는 Vitest 기본 timeout 5초를 넘길 수 있다.

- 이 파일의 모든 테스트에 30초(`30_000`) 이상의 timeout을 준다 (예: `describe`의 옵션이나 각 `it`의 세 번째 인자). 또는 `beforeAll`(timeout 60초)에서 한 번 미리 lint해 설정을 읽어 둔 뒤 각 테스트를 돌린다.
- `vitest.config.mts`의 전역 `testTimeout`은 바꾸지 않는다. 이유: 다른 테스트의 느려짐을 숨긴다.

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # boundary.test.ts의 기존·추가 케이스 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - 바뀐 파일이 `eslint.config.mjs`, `src/lib/boundary.test.ts`, `phases/0-setup/index.json`뿐인가?
   - ADR 기술 스택과 의존성 목록을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가?
3. 결과에 따라 `phases/0-setup/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 기존 테스트 케이스를 지우거나 기대값을 약하게 바꾸지 마라. 이유: 이 step은 규칙을 넓히는 수정이다.
- 패키지를 설치하거나 `package.json`, `package-lock.json`을 바꾸지 마라. 이유: ESLint 기본 규칙(`no-restricted-syntax`)만으로 된다.
- `src/types/index.ts`, `src/app/` 파일을 고치지 마라. 이유: 이 step의 범위가 아니다.
- `src/lib/`에 `boundary.test.ts` 말고 다른 파일을 만들지 마라. 이유: 계산 코드는 다음 phase(1-metrics)에서 만든다.
- `.gitignore`, `scripts/`, `.claude/`, `.codex/`, `.github/`, `AGENTS.md`, `CLAUDE.md`, `docs/`를 고치지 마라. 이유: 하네스와 문서는 이 step의 범위가 아니다.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지). 이유: 이 브랜치는 이미 push되어 있다.
